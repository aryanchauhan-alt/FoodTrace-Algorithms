"use server";

import { Finding, TEST_TYPES } from "@/features/snap/schema";
import { requireUser } from "@/lib/auth";
import { aiConfigured, AiError, generateJson } from "@/lib/ai/gemini";
import { createClient } from "@/lib/supabase/server";

/* Snap-to-Recall: photo of a lab report → AI vision reads it → database finds the lot → recall impact
   → bilingual recall notice. Everything here is read-only; saving the result is a separate, confirmed step. */

export type ScanResult = { ok: true; finding: Finding } | { ok: false; message: string };

const SCHEMA = {
  type: "object",
  properties: {
    lot_code: { type: "string", description: "Batch/lot number exactly as printed, e.g. IL-2026-0144 or FL-2026-0101. Empty if absent." },
    product_or_ingredient: { type: "string" },
    test_type: { type: "string", enum: [...TEST_TYPES] },
    parameter: { type: "string", description: "What was measured, e.g. 'Lead (Pb)', 'Salmonella', 'Aflatoxin B1'" },
    measured_value: { type: "number", nullable: true, description: "Numeric result. For 'Detected' use 1, 'Not detected' use 0." },
    unit: { type: "string" },
    lower_limit: { type: "number", nullable: true },
    upper_limit: { type: "number", nullable: true, description: "Maximum permitted / specification limit" },
    lab_name: { type: "string" },
    tested_on: { type: "string", description: "Date of the test as YYYY-MM-DD if possible" },
    stated_verdict: { type: "string", enum: ["pass", "fail", "unclear"] },
  },
  required: ["lot_code", "parameter", "test_type", "stated_verdict"],
};

export async function scanReport(form: FormData): Promise<ScanResult> {
  await requireUser();
  if (!aiConfigured()) return { ok: false, message: "AI is not configured (GEMINI_API_KEY is empty). Enter the report values by hand below." };
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo or PDF of the lab report." };
  if (file.size > 8 * 1024 * 1024) return { ok: false, message: "File is larger than 8 MB." };
  if (!/^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf)$/.test(file.type)) return { ok: false, message: "Use a PNG, JPG, WEBP, HEIC photo or a PDF." };
  try {
    const data = Buffer.from(await file.arrayBuffer()).toString("base64");
    const raw = await generateJson<unknown>({
      system: "You read food-safety laboratory reports and certificates of analysis. Extract exactly what is printed. Never guess a lot code. If several parameters are listed, pick the one that failed, or else the first.",
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: file.type, data } }, { text: "Extract the test result from this report." }] }],
      json: SCHEMA, temperature: 0,
    });
    const p = Finding.safeParse(raw);
    return p.success ? { ok: true, finding: p.data } : { ok: false, message: "Couldn't read the report clearly — check the values by hand." };
  } catch (e) {
    return { ok: false, message: e instanceof AiError ? e.message : "Reading the report failed." };
  }
}

/* ---------------------------------------------------------------------------------------------- */

export type Analysis = {
  ok: true;
  finding: Finding;
  verdict: "fail" | "pass" | "unknown";
  verdictReason: string;
  subject: { type: "ingredient_lot" | "finished_lot"; id: string; code: string; name: string; status: string; supplier?: string } | null;
  risk: { p_fail: number; band: string } | null;
  impact: { totals: Record<string, number>; products: string[]; retailers: { name: string; city: string }[]; finishedLots: { id: string; code: string; product: string; units: number }[] } | null;
  notice: { en: string; hi: string; drafted_by: "ai" | "template" };
} | { ok: false; message: string };

function decide(f: Finding): { verdict: "fail" | "pass" | "unknown"; reason: string } {
  const v = f.measured_value;
  if (v != null && (f.upper_limit != null || f.lower_limit != null)) {
    if (f.upper_limit != null && v > f.upper_limit) return { verdict: "fail", reason: `${v} ${f.unit} is above the limit of ${f.upper_limit} ${f.unit}` };
    if (f.lower_limit != null && v < f.lower_limit) return { verdict: "fail", reason: `${v} ${f.unit} is below the minimum of ${f.lower_limit} ${f.unit}` };
    return { verdict: "pass", reason: `${v} ${f.unit} is within limits` };
  }
  if (f.stated_verdict !== "unclear") return { verdict: f.stated_verdict, reason: `The report states “${f.stated_verdict}”` };
  return { verdict: "unknown", reason: "No value with limits, and no stated verdict" };
}

export async function analyseFinding(input: Finding): Promise<Analysis> {
  await requireUser();
  const p = Finding.safeParse(input);
  if (!p.success) return { ok: false, message: "Some values are invalid." };
  const f = p.data;
  const code = f.lot_code.toUpperCase().replace(/\s+/g, "");
  const sb = await createClient();
  const { verdict, reason } = decide(f);

  let subject: NonNullable<Extract<Analysis, { ok: true }>["subject"]> | null = null;
  if (/^IL-/.test(code)) {
    const { data } = await sb.from("ingredient_lot").select("id, lot_code, status, ingredient:ingredient_id(name), supplier:supplier_id(name)").eq("lot_code", code).maybeSingle();
    if (data) subject = { type: "ingredient_lot", id: data.id, code: data.lot_code, name: data.ingredient?.name ?? "", status: data.status, supplier: data.supplier?.name };
  } else if (/^FL-/.test(code)) {
    const { data } = await sb.from("finished_lot").select("id, lot_code, status, batch:batch_id(product:product_id(name))").eq("lot_code", code).maybeSingle();
    if (data) subject = { type: "finished_lot", id: data.id, code: data.lot_code, name: data.batch?.product?.name ?? "", status: data.status };
  }

  let impact: Extract<Analysis, { ok: true }>["impact"] = null;
  let risk: Extract<Analysis, { ok: true }>["risk"] = null;
  if (subject) {
    const { data } = await sb.rpc("recall_impact", { p_source_type: subject.type, p_source_id: subject.id });
    const imp = data as unknown as { totals: Record<string, number>; batches: { product_name: string }[]; retailers: { name: string; city: string }[];
                                     finished_lots: { id: string; lot_code: string; product_name: string; units_affected: number }[] } | null;
    if (imp) impact = { totals: imp.totals, products: [...new Set(imp.batches.map((b) => b.product_name))], retailers: imp.retailers,
                        finishedLots: imp.finished_lots.map((l) => ({ id: l.id, code: l.lot_code, product: l.product_name, units: l.units_affected })) };
    if (subject.type === "ingredient_lot") {
      const { data: scores } = await sb.rpc("lot_risk_scores");
      const s = scores?.find((r) => r.lot_id === subject!.id);
      if (s) risk = { p_fail: s.p_fail, band: s.risk_band };
    }
  }

  const notice = await draftNotice(f, subject, impact, reason);
  return { ok: true, finding: f, verdict, verdictReason: reason, subject, risk, impact, notice };
}

function reasonHi(f: Finding): string {
  const v = f.measured_value;
  if (v != null && f.upper_limit != null && v > f.upper_limit) return `${v} ${f.unit}, जो ${f.upper_limit} ${f.unit} की सीमा से ज़्यादा है`;
  if (v != null && f.lower_limit != null && v < f.lower_limit) return `${v} ${f.unit}, जो न्यूनतम ${f.lower_limit} ${f.unit} से कम है`;
  if (v != null) return `${v} ${f.unit}, सीमा के भीतर`;
  return f.stated_verdict === "fail" ? "रिपोर्ट के अनुसार नमूना मानक के अनुरूप नहीं है" : "परिणाम स्पष्ट नहीं है";
}

async function draftNotice(f: Finding, subject: Extract<Analysis, { ok: true }>["subject"], impact: Extract<Analysis, { ok: true }>["impact"], reason: string) {
  const products = impact?.products.join(", ") || subject?.name || f.product_or_ingredient || "the affected product";
  const lots = impact?.finishedLots.map((l) => l.code).join(", ") || subject?.code || f.lot_code;
  const template = {
    en: `PRODUCT RECALL NOTICE\n\nAs a precaution, we are recalling ${products} (lot numbers: ${lots}). A laboratory test${f.lab_name ? ` by ${f.lab_name}` : ""} found ${f.parameter || "a quality problem"}: ${reason}.\n\nIf you have this product, please do not eat it. Return it to the place of purchase for a full refund. Retailers: remove these lots from shelves and hold them for collection.\n\nWe apologise for the inconvenience. For questions, contact our customer care.`,
    hi: `उत्पाद वापसी सूचना\n\nसावधानी के तौर पर हम ${products} (लॉट नंबर: ${lots}) वापस मंगा रहे हैं। ${f.lab_name ? `${f.lab_name} की ` : ""}प्रयोगशाला जाँच में ${f.parameter || "गुणवत्ता समस्या"} पाया गया: ${reasonHi(f)}।\n\nयदि आपके पास यह उत्पाद है तो कृपया इसका सेवन न करें। पूरा पैसा वापस पाने के लिए इसे खरीद की जगह पर लौटाएँ। विक्रेता: इन लॉट को अलमारियों से हटाकर अलग रखें।\n\nअसुविधा के लिए हमें खेद है। प्रश्नों के लिए हमारी ग्राहक सेवा से संपर्क करें।`,
    drafted_by: "template" as const,
  };
  if (!aiConfigured()) return template;
  try {
    const out = await generateJson<{ en: string; hi: string }>({
      system: "You write short, calm, legally careful consumer food-recall notices for India. Plain language, no blame, clear action. Use only the facts given.",
      contents: [{ role: "user", parts: [{ text: JSON.stringify({ products, lot_numbers: lots, hazard: f.parameter, finding: reason, lab: f.lab_name, test_date: f.tested_on,
        retailers_reached: impact?.totals.retailers ?? null, units: impact?.totals.units_affected ?? null }) }] }],
      json: { type: "object", properties: { en: { type: "string", description: "Notice in English, under 130 words" }, hi: { type: "string", description: "Same notice in Hindi (Devanagari), under 130 words" } }, required: ["en", "hi"] },
      temperature: 0.3,
    });
    return out.en && out.hi ? { ...out, drafted_by: "ai" as const } : template;
  } catch {
    return template;
  }
}

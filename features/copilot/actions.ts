"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { aiConfigured, AiError, generate, textOf, type Content, type Part } from "@/lib/ai/gemini";
import { runTool, TOOLS, type RecordRef } from "@/services/copilot-tools";

export type Lang = "en" | "hi";
export type ChatTurn = { role: "user" | "assistant"; text: string };
export type CopilotReply = {
  ok: boolean;
  text: string;
  records: RecordRef[];
  tools: string[];           // which database tools were used — shown as evidence
  mode: "ai" | "keyword";
};

const Input = z.object({
  lang: z.enum(["en", "hi"]),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(2000) })).min(1).max(20),
});

const SYSTEM = (lang: Lang, today: string) => `You are FoodTrace Copilot, an assistant for a packaged-food company's traceability and food-safety team in India.
Today is ${today}.
Rules:
- Answer ONLY from the results of the tools. Never invent lot codes, numbers, names or dates. If tools return nothing, say so.
- Call tools whenever the question is about the company's data. You may call several tools.
- Ingredient lot codes look like IL-2026-0144, finished lots FL-2026-0101, shipments SH-…, batches PB-….
- If the user names a lot by ingredient (e.g. "the turmeric lot"), first use search_records to find its code.
- Be short and practical: 2–6 sentences or a compact list. Mention key numbers. Suggest one next step when useful.
- Reply in ${lang === "hi" ? "Hindi (Devanagari script); keep lot codes, product names and numbers as they are" : "English"}.
- You cannot change data. If asked to change something, explain which screen does it.`;

export async function askCopilot(input: z.infer<typeof Input>): Promise<CopilotReply> {
  await requireUser();
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, text: "Invalid question.", records: [], tools: [], mode: "keyword" };
  const { lang, history } = parsed.data;
  if (!aiConfigured()) return keywordAnswer(history.at(-1)!.text, lang);

  const contents: Content[] = history.map((t) => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: t.text }] }));
  const records = new Map<string, RecordRef>();
  const used: string[] = [];
  try {
    const deadline = Date.now() + 40_000; // past this, answer from keyword mode instead of keeping the user waiting
    for (let round = 0; round < 5; round++) {
      if (Date.now() > deadline) throw new AiError("The AI service is too slow right now.");
      const reply = await generate({ contents, system: SYSTEM(lang, new Date().toISOString().slice(0, 10)), tools: TOOLS });
      const calls = reply.parts.filter((p): p is Extract<Part, { functionCall: unknown }> => "functionCall" in p);
      if (!calls.length) {
        return { ok: true, text: textOf(reply) || (lang === "hi" ? "मुझे कोई उत्तर नहीं मिला।" : "I couldn't find an answer."),
                 records: [...records.values()].slice(0, 12), tools: used, mode: "ai" };
      }
      contents.push(reply); // keep the model turn as-is (thought signatures included)
      const responses: Part[] = [];
      for (const c of calls.slice(0, 4)) {
        const name = c.functionCall.name;
        const result = await runTool(name, c.functionCall.args ?? {});
        used.push(name);
        for (const r of result.records) records.set(`${r.kind}:${r.code}`, r);
        responses.push({ functionResponse: { name, response: { result: result.data } } });
      }
      contents.push({ role: "user", parts: responses });
    }
    return { ok: true, text: lang === "hi" ? "प्रश्न बहुत जटिल है — कृपया छोटा प्रश्न पूछें।" : "That needed too many steps — try a narrower question.",
             records: [...records.values()], tools: used, mode: "ai" };
  } catch (e) {
    console.error("[copilot] AI call failed:", e instanceof Error ? `${e.name}: ${e.message}` : e);
    const fallback = await keywordAnswer(history.at(-1)!.text, lang);
    const note = e instanceof AiError ? e.message : "The AI service failed.";
    return { ...fallback, text: `${note} ${lang === "hi" ? "कीवर्ड मोड से उत्तर:" : "Answer from keyword mode:"}\n\n${fallback.text}` };
  }
}

/* ---------------- keyword mode: works without an API key, English + Hindi keywords ---------------- */

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

/* Hindi ingredient/product words → the English names stored in the database (keyword mode only). */
const HI_WORDS: Record<string, string> = {
  "हल्दी": "turmeric", "मिर्च": "chilli", "टमाटर": "tomato", "दूध": "milk", "गेहूँ": "wheat", "गेहूं": "wheat", "बाजरा": "millet",
  "गुड़": "jaggery", "तेल": "oil", "चावल": "rice", "आम": "mango", "जीरा": "cumin", "धनिया": "coriander", "दही": "curd", "चीनी": "sugar", "मसाला": "masala",
};

async function keywordAnswer(question: string, lang: Lang): Promise<CopilotReply> {
  const q = question.toLowerCase();
  const hi = lang === "hi";
  const il = question.match(/IL-\d{4}-\d{3,}/i)?.[0];
  const fl = question.match(/FL-\d{4}-\d{3,}/i)?.[0];
  const out = (text: string, records: RecordRef[], tools: string[]): CopilotReply => ({ ok: true, text, records, tools, mode: "keyword" });

  if (il) {
    const r = await runTool("recall_impact", { ingredient_lot_code: il });
    const d = r.data as { error?: string; totals?: Record<string, number>; products?: string[]; retailers?: string[] };
    if (d.error || !d.totals) return out(hi ? `${il} नहीं मिला।` : `${il} was not found or is not visible to you.`, [], ["recall_impact"]);
    const t = d.totals;
    if (!t.finished_lots) return out(hi ? `${il.toUpperCase()} अभी किसी बैच में इस्तेमाल नहीं हुआ है, इसलिए यह किसी दुकान तक नहीं पहुँचा।`
                                         : `${il.toUpperCase()} has not been used in any batch yet, so it has not reached any shop.`, r.records, ["recall_impact"]);
    return out(hi
      ? `${il.toUpperCase()} ${t.batches} बैच, ${t.finished_lots} तैयार लॉट और ${t.shipments} शिपमेंट में गया — ${t.retailers} रिटेलर तक, कुल ${t.units_affected} यूनिट। उत्पाद: ${d.products?.join(", ")}।`
      : `${il.toUpperCase()} went into ${t.batches} batches and ${t.finished_lots} finished lots, then ${t.shipments} shipments to ${t.retailers} retailers — ${t.units_affected} units in all. Products: ${d.products?.join(", ")}.`,
      r.records, ["recall_impact"]);
  }
  if (fl) {
    const r = await runTool("trace_backward", { finished_lot_code: fl });
    const d = r.data as { error?: string; product?: string; ingredients?: { lot_code: string; ingredient: string; supplier: string; farm: string }[] };
    if (d.error || !d.ingredients) return out(hi ? `${fl} नहीं मिला।` : `${fl} was not found or is not visible to you.`, [], ["trace_backward"]);
    const list = d.ingredients.map((i) => `${i.ingredient} (${i.lot_code}, ${i.supplier}, ${i.farm})`).join("; ");
    return out(hi ? `${fl.toUpperCase()} (${d.product}) में ये सामग्री लॉट हैं: ${list}।` : `${fl.toUpperCase()} (${d.product}) was made from: ${list}.`, r.records, ["trace_backward"]);
  }
  if (has(q, "risk", "predict", "जोखिम", "खतरा", "fail next", "likely")) {
    const r = await runTool("lot_risk", { limit: 5 });
    const d = r.data as { model: { lift: number; trained_on: number }; lots: { lot: string; ingredient: string; supplier: string; p_fail: number }[] };
    const list = d.lots.map((l) => `${l.lot} ${l.ingredient} — ${Math.round(l.p_fail * 100)}%`).join("; ");
    return out(hi ? `सबसे जोखिम वाले लॉट: ${list}। मॉडल ${d.model.trained_on} जाँचे गए लॉट से सीखा है।`
                  : `Riskiest lots: ${list}. The model learned from ${d.model.trained_on} tested lots; its top 10% catches failures ${d.model.lift}× more often than average.`, r.records, ["lot_risk"]);
  }
  if (has(q, "expir", "expiry", "समाप्त", "एक्सपायर", "खराब होने")) {
    const days = Number(q.match(/(\d+)\s*(day|din|दिन)/)?.[1] ?? 14);
    const r = await runTool("expiring_stock", { days });
    const d = r.data as { count: number; units: number };
    return out(hi ? `अगले ${days} दिनों में ${d.count} लॉट (${d.units} यूनिट) एक्सपायर होंगे।` : `${d.count} lots (${d.units} units) expire within ${days} days.`, r.records, ["expiring_stock"]);
  }
  if (has(q, "supplier", "vendor", "आपूर्ति", "सप्लायर")) {
    const r = await runTool("supplier_scorecard");
    const d = r.data as { supplier: string; score: number; late: number; failed_tests: number }[];
    const w = d[0], b = d.at(-1)!;
    return out(hi ? `सबसे कमज़ोर सप्लायर ${w.supplier} (स्कोर ${w.score}, ${w.late} देर से डिलीवरी, ${w.failed_tests} फेल टेस्ट)। सबसे अच्छा ${b.supplier} (${b.score})।`
                  : `Weakest supplier: ${w.supplier} (score ${w.score}, ${w.late} late deliveries, ${w.failed_tests} failed tests). Best: ${b.supplier} (${b.score}).`, r.records, ["supplier_scorecard"]);
  }
  if (has(q, "fail", "test", "lab", "फेल", "जाँच", "टेस्ट")) {
    const r = await runTool("failed_tests", { limit: 5 });
    const d = r.data as { test: string; subject: string; parameter: string; value: number; unit: string }[];
    return out((hi ? "हाल के फेल टेस्ट: " : "Latest failed tests: ") + d.map((t) => `${t.test} ${t.parameter} ${t.value ?? ""}${t.unit ?? ""} (${t.subject})`).join("; "), r.records, ["failed_tests"]);
  }
  if (has(q, "temperature", "cold", "तापमान", "ठंड")) {
    const r = await runTool("shipments", { only_temperature_excursions: true, limit: 8 });
    const d = r.data as { code: string; to: string; max_temp_c: number }[];
    return out(hi ? `${d.length} शिपमेंट में तापमान सीमा टूटी: ${d.map((s) => s.code).join(", ")}।` : `${d.length} shipments had cold-chain temperature breaches: ${d.map((s) => `${s.code} → ${s.to}`).join("; ")}.`, r.records, ["shipments"]);
  }
  if (has(q, "shipment", "delay", "late", "शिपमेंट", "देरी")) {
    const r = await runTool("shipments", { status: has(q, "delay", "late", "देरी") ? "delayed" : "in_transit", limit: 8 });
    const d = r.data as { code: string; to: string; status: string }[];
    return out((hi ? "शिपमेंट: " : "Shipments: ") + (d.map((s) => `${s.code} → ${s.to} (${s.status})`).join("; ") || (hi ? "कोई नहीं" : "none")), r.records, ["shipments"]);
  }
  if (has(q, "recall", "रिकॉल", "वापस")) {
    const r = await runTool("active_recalls");
    const d = r.data as { code: string; title: string; recovery_pct: number }[];
    return out((hi ? "खुले रिकॉल: " : "Open recalls: ") + (d.map((x) => `${x.code} ${x.title} (${x.recovery_pct ?? 0}%)`).join("; ") || (hi ? "कोई नहीं" : "none")), r.records, ["active_recalls"]);
  }
  if (has(q, "stock", "inventory", "स्टॉक", "माल")) {
    const r = await runTool("inventory_summary");
    const d = r.data as { product: string; available: number; below_min: boolean }[];
    const low = d.filter((p) => p.below_min);
    return out(hi ? `${d.length} उत्पाद; ${low.length} न्यूनतम स्टॉक से नीचे: ${low.map((p) => p.product).join(", ") || "कोई नहीं"}।`
                  : `${d.length} products in stock; ${low.length} below minimum: ${low.map((p) => p.product).join(", ") || "none"}.`, r.records, ["inventory_summary"]);
  }
  const hiHits = Object.entries(HI_WORDS).filter(([h]) => question.includes(h)).map(([, en]) => en);
  const words = [...hiHits, ...question.replace(/[^\p{L}\p{N}\s-]/gu, " ").split(/\s+/).filter((w) => w.length > 3)];
  for (const w of words) {
    const r = await runTool("search_records", { query: w });
    if (!r.records.length) continue;
    // "where did the turmeric lot go?" → trace the newest matching ingredient lot
    const lots = r.records.filter((x) => x.kind === "Ingredient lot").slice(0, 8);
    if (lots.length && has(q, "where", "go", "reach", "shop", "retailer", "कहाँ", "कहां", "दुकान", "पहुँच", "पहुंच", "गया")) {
      // pick the first matching lot that actually went into products
      for (const lot of lots) {
        const imp = await runTool("recall_impact", { ingredient_lot_code: lot.code });
        if (((imp.data as { totals?: Record<string, number> }).totals?.finished_lots ?? 0) > 0) {
          const again = await keywordAnswer(`${lot.code} ${question}`, lang);
          return { ...again, tools: ["search_records", ...again.tools] };
        }
      }
    }
    return out(hi ? `"${w}" से मिलते रिकॉर्ड:` : `Records matching "${w}":`, r.records, ["search_records"]);
  }
  return out(hi ? "मैं समझ नहीं पाया। लॉट कोड (जैसे IL-2026-0144), एक्सपायरी, सप्लायर, जोखिम, फेल टेस्ट या शिपमेंट के बारे में पूछें।"
                : "I didn't catch that. Ask about a lot code (e.g. IL-2026-0144), expiring stock, suppliers, risk, failed tests, shipments or recalls.", [], []);
}

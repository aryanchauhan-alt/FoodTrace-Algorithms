import "server-only";
import { createClient } from "@/lib/supabase/server";
import { href } from "@/lib/links";
import type { FunctionDeclaration } from "@/lib/ai/gemini";

/* The Copilot may ONLY call these whitelisted read-only tools. Each runs through the signed-in user's
   Supabase client, so Row Level Security decides what the AI can see — it never gets raw SQL. */

export type RecordRef = { kind: string; code: string; label: string; detail?: string; href?: string | null };
export type ToolResult = { data: unknown; records: RecordRef[] };

const str = { type: "string" } as const;
const int = { type: "integer" } as const;

export const TOOLS: FunctionDeclaration[] = [
  { name: "search_records", description: "Find ingredient lots, finished lots, production batches or shipments by code or name (e.g. 'IL-2026-0144', 'turmeric', 'Fresh Mart').",
    parameters: { type: "object", properties: { query: str }, required: ["query"] } },
  { name: "recall_impact", description: "Forward trace of an ingredient lot: which batches, finished lots, warehouses, shipments and retailers it reached, and how many units. Use for 'where did lot X go', 'what if we recall X'.",
    parameters: { type: "object", properties: { ingredient_lot_code: { ...str, description: "Code like IL-2026-0144" } }, required: ["ingredient_lot_code"] } },
  { name: "trace_backward", description: "Backward trace of a finished lot: which ingredient lots, suppliers and farms went into it.",
    parameters: { type: "object", properties: { finished_lot_code: { ...str, description: "Code like FL-2026-0101" } }, required: ["finished_lot_code"] } },
  { name: "expiring_stock", description: "Finished-goods stock that expires within N days.",
    parameters: { type: "object", properties: { days: { ...int, description: "Window in days, default 14" } } } },
  { name: "supplier_scorecard", description: "Supplier performance scores (0-100) with late deliveries, failed tests, rejections and quantity discrepancies." },
  { name: "lot_risk", description: "Machine-learning (naive Bayes) predicted probability that ingredient lots fail lab tests, learned from history. Returns the riskiest lots and model quality.",
    parameters: { type: "object", properties: { limit: { ...int, description: "How many lots, default 8" }, only_untested_or_pending: { type: "boolean", description: "Only lots not yet accepted/rejected" } } } },
  { name: "failed_tests", description: "Most recent failed quality tests with the parameter, value and limits.",
    parameters: { type: "object", properties: { limit: { ...int, description: "default 10" } } } },
  { name: "shipments", description: "Shipments, optionally filtered by status (planned, in_transit, delivered, delayed, cancelled) or only those with cold-chain temperature excursions.",
    parameters: { type: "object", properties: { status: str, only_temperature_excursions: { type: "boolean" }, limit: { ...int, description: "default 10" } } } },
  { name: "inventory_summary", description: "Stock per product: available, on hold, quarantined, expiring within 14 days, minimum stock level." },
  { name: "active_recalls", description: "Open recalls (investigating or active) with units affected and recovery percentage." },
];

const clamp = (v: unknown, d: number, max = 25) => Math.max(1, Math.min(max, Number.isFinite(Number(v)) ? Number(v) : d));
const kindHref = (kind: string, id: string) =>
  kind === "ingredient_lot" ? href.ingredientLot(id) : kind === "finished_lot" ? href.finishedLot(id)
  : kind === "production_batch" ? href.batch(id) : kind === "shipment" ? href.shipment(id) : null;
const KIND_LABEL: Record<string, string> = { ingredient_lot: "Ingredient lot", finished_lot: "Finished lot", production_batch: "Batch", shipment: "Shipment" };

async function lotIdByCode(table: "ingredient_lot" | "finished_lot", code: string) {
  const sb = await createClient();
  const { data } = await sb.from(table).select("id, lot_code").ilike("lot_code", code.trim()).maybeSingle();
  return data;
}

type Impact = {
  totals: Record<string, number>;
  batches: { id: string; batch_code: string; product_name: string; factory_name: string }[];
  finished_lots: { id: string; lot_code: string; product_name?: string; units_affected?: number; status?: string }[];
  retailers: { id: string; name: string; city: string }[];
};

export async function runTool(name: string, args: Record<string, unknown> = {}): Promise<ToolResult> {
  const sb = await createClient();
  switch (name) {
    case "search_records": {
      const { data } = await sb.rpc("trace_search", { p_query: String(args.query ?? "").slice(0, 80) });
      const rows = (data ?? []).slice(0, 10);
      return { data: rows.map(({ kind, code, label }) => ({ kind, code, label })),
               records: rows.map((r) => ({ kind: KIND_LABEL[r.kind] ?? r.kind, code: r.code, label: r.label, href: kindHref(r.kind, r.id) })) };
    }
    case "recall_impact": {
      const lot = await lotIdByCode("ingredient_lot", String(args.ingredient_lot_code ?? ""));
      if (!lot) return { data: { error: "No ingredient lot with that code is visible to you." }, records: [] };
      const { data } = await sb.rpc("recall_impact", { p_source_type: "ingredient_lot", p_source_id: lot.id });
      const imp = data as unknown as Impact;
      return {
        data: { lot: lot.lot_code, totals: imp.totals, products: [...new Set(imp.batches.map((b) => b.product_name))],
                retailers: imp.retailers.slice(0, 12).map((r) => `${r.name} (${r.city})`) },
        records: [
          { kind: "Ingredient lot", code: lot.lot_code, label: "Source", href: href.ingredientLot(lot.id) },
          ...imp.finished_lots.slice(0, 6).map((l) => ({ kind: "Finished lot", code: l.lot_code, label: l.product_name ?? "", detail: l.units_affected ? `${l.units_affected} units` : undefined,
                                                         href: href.finishedLot(l.id) })),
          { kind: "Simulator", code: "Open", label: "Full recall impact", href: `/app/recalls/simulate?lot=${lot.id}` },
        ],
      };
    }
    case "trace_backward": {
      const lot = await lotIdByCode("finished_lot", String(args.finished_lot_code ?? ""));
      if (!lot) return { data: { error: "No finished lot with that code is visible to you." }, records: [] };
      const { data } = await sb.rpc("trace_backward", { p_finished_lot_id: lot.id });
      const t = data as unknown as { source: Record<string, unknown>; inputs: Record<string, unknown>[] };
      const ings = (t?.inputs ?? []).map((i) => ({ lot_code: i.lot_code, ingredient: i.ingredient_name, supplier: i.supplier_name, farm: i.farm_name, status: i.status, id: i.id }));
      return { data: { finished_lot: lot.lot_code, product: t?.source?.product_name, batch: t?.source?.batch_code,
                       ingredients: ings.map((i) => ({ lot_code: i.lot_code, ingredient: i.ingredient, supplier: i.supplier, farm: i.farm, status: i.status })) },
               records: [{ kind: "Finished lot", code: lot.lot_code, label: String(t?.source?.product_name ?? ""), href: href.finishedLot(lot.id) },
                         ...ings.slice(0, 8).map((i) => ({ kind: "Ingredient lot", code: String(i.lot_code), label: `${i.ingredient} · ${i.supplier}`, href: i.id ? href.ingredientLot(String(i.id)) : null }))] };
    }
    case "expiring_stock": {
      const { data } = await sb.rpc("expiring_lots", { p_days: clamp(args.days, 14, 365) });
      const rows = data ?? [];
      return { data: { count: rows.length, units: rows.reduce((a, r) => a + r.quantity_on_hand, 0),
                       lots: rows.slice(0, 15).map((r) => ({ lot: r.lot_code, product: r.product_name, warehouse: r.warehouse_name, units: r.quantity_on_hand, days_left: r.days_left })) },
               records: rows.slice(0, 8).map((r) => ({ kind: "Finished lot", code: r.lot_code, label: r.product_name, detail: `${r.quantity_on_hand} units · ${r.days_left} d left`, href: href.finishedLot(r.finished_lot_id) })) };
    }
    case "supplier_scorecard": {
      const { data } = await sb.rpc("supplier_scorecard");
      const rows = [...(data ?? [])].sort((a, b) => a.score - b.score);
      return { data: rows.map((r) => ({ supplier: r.supplier_name, score: r.score, lots: r.lots, late: r.late_deliveries, failed_tests: r.failed_tests, rejected: r.rejected_lots, qty_discrepancy_pct: r.qty_discrepancy_pct })),
               records: rows.slice(0, 6).map((r) => ({ kind: "Supplier", code: r.supplier_code, label: r.supplier_name, detail: `score ${r.score}`, href: href.supplier(r.supplier_id) })) };
    }
    case "lot_risk": {
      const [{ data }, { data: stats }] = await Promise.all([sb.rpc("lot_risk_scores"), sb.rpc("risk_model_stats")]);
      let rows = [...(data ?? [])];
      if (args.only_untested_or_pending) rows = rows.filter((r) => r.status === "pending" || r.status === "quarantined");
      rows = rows.sort((a, b) => b.p_fail - a.p_fail).slice(0, clamp(args.limit, 8));
      return { data: { model: stats, lots: rows.map((r) => ({ lot: r.lot_code, ingredient: r.ingredient, supplier: r.supplier, status: r.status, p_fail: r.p_fail, band: r.risk_band, factors: r.factors })) },
               records: rows.map((r) => ({ kind: "Ingredient lot", code: r.lot_code, label: `${r.ingredient} · ${r.supplier}`, detail: `${Math.round(r.p_fail * 100)}% risk`, href: href.ingredientLot(r.lot_id) })) };
    }
    case "failed_tests": {
      const { data } = await sb.from("v_failed_quality_tests").select("*").order("tested_at", { ascending: false }).limit(clamp(args.limit, 10));
      const rows = data ?? [];
      return { data: rows.map((r) => ({ test: r.test_code, subject: `${r.subject_code} ${r.subject_name}`, parameter: r.parameter, value: r.measured_value, unit: r.unit, limits: [r.lower_limit, r.upper_limit], lab: r.lab_name, at: r.tested_at, supplier: r.supplier_name, recall: r.linked_recall })),
               records: rows.slice(0, 8).map((r) => ({ kind: "Failed test", code: r.test_code ?? "", label: `${r.parameter} · ${r.subject_code}`, detail: `${r.measured_value ?? ""} ${r.unit ?? ""}`.trim(), href: r.id ? href.qualityTest(r.id) : null })) };
    }
    case "shipments": {
      let q = sb.from("v_shipment_tracking").select("*").order("planned_dispatch_at", { ascending: false }).limit(clamp(args.limit, 10));
      const st = String(args.status ?? "");
      if (["planned", "in_transit", "delivered", "delayed", "cancelled"].includes(st)) q = q.eq("status", st as "planned");
      if (args.only_temperature_excursions) q = q.eq("has_temperature_excursion", true);
      const { data } = await q;
      const rows = data ?? [];
      return { data: rows.map((r) => ({ code: r.shipment_code, status: r.status, from: r.warehouse_name, to: `${r.retailer_name} (${r.destination_city})`, units: r.units, late: r.is_late, temp_excursion: r.has_temperature_excursion, max_temp_c: r.max_temp_c, eta: r.expected_arrival_at })),
               records: rows.slice(0, 8).map((r) => ({ kind: "Shipment", code: r.shipment_code ?? "", label: `→ ${r.retailer_name}`, detail: `${r.status}${r.has_temperature_excursion ? " · temp breach" : ""}`, href: r.id ? href.shipment(r.id) : null })) };
    }
    case "inventory_summary": {
      const { data } = await sb.rpc("inventory_by_product");
      const rows = data ?? [];
      return { data: rows.map((r) => ({ product: r.name, sku: r.sku, available: r.available, on_hold: r.on_hold, quarantined: r.quarantined, expiring_14d: r.expiring_14d, min_stock: r.min_stock_units, below_min: r.available < r.min_stock_units })),
               records: rows.filter((r) => r.available < r.min_stock_units).slice(0, 6).map((r) => ({ kind: "Product", code: r.sku, label: r.name, detail: `${r.available} available (min ${r.min_stock_units})`, href: href.product(r.product_id) })) };
    }
    case "active_recalls": {
      const { data } = await sb.from("v_active_recalls").select("*").limit(15);
      const rows = data ?? [];
      return { data: rows.map((r) => ({ code: r.recall_code, title: r.title, status: r.status, severity: r.severity, hazard: r.hazard_type, source: r.source_code, units_affected: r.units_affected, recovery_pct: r.recovery_pct, simulation: r.is_simulation })),
               records: rows.slice(0, 6).map((r) => ({ kind: "Recall", code: r.recall_code ?? "", label: r.title ?? "", detail: `${r.severity} · ${r.recovery_pct ?? 0}% recovered`, href: "/app/recalls" })) };
    }
    default:
      return { data: { error: `Tool ${name} is not allowed.` }, records: [] };
  }
}

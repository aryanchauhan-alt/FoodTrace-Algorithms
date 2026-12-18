import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FlowEdgeInput, FlowNodeInput } from "@/lib/algorithms/graph-flow";
import type { InspectionJob, SortableLot, StockLotCandidate } from "@/lib/algorithms/dp-sorting";

export type PassportSeed = {
  id: string;
  lotCode: string;
  productName: string;
  sku: string;
  status: string;
  packagedOn: string;
  expiryDate: string;
  claims: { label: string; value: string }[];
};

export type AlgorithmWorkbenchData = {
  // Member 1: Graph Flow + Johnson + Fibonacci Heap
  flowNodes: FlowNodeInput[];
  flowEdges: FlowEdgeInput[];
  // Member 2: RSA-CRT + Merkle + String Matching
  passports: PassportSeed[];
  labCorpusText: string;
  matcherPatterns: { pattern: string; category: string }[];
  // Member 3: Knapsack DP vs FEFO + Lab Scheduling + Radix Sort
  stockLots: StockLotCandidate[];
  products: { id: string; name: string }[];
  inspectionJobs: InspectionJob[];
  sortableLots: SortableLot[];
  summary: {
    nodesCount: number;
    edgesCount: number;
    lotsCount: number;
    testsCount: number;
  };
};

type RawNetwork = {
  nodes: { id: string; kind: "farm" | "supplier" | "factory" | "warehouse" | "retailer"; code: string; name: string; place: string; tag?: string }[];
  flows: { from: string; to: string; stage: string; count: number; volume: number }[];
};

export async function getAlgorithmWorkbenchData(): Promise<AlgorithmWorkbenchData> {
  const sb = await createClient();

  const [networkRes, riskRes, supRiskRes, facRes, whRes, flRes, testsRes, ingRes, invRes, ilRes] = await Promise.all([
    sb.rpc("supply_network"),
    sb.rpc("lot_risk_scores"),
    sb.rpc("supplier_risk"),
    sb.from("factory").select("id, daily_capacity_units"),
    sb.from("warehouse").select("id, capacity_units"),
    sb.from("finished_lot")
      .select("id, lot_code, status, packaged_on, expiry_date, quantity_units, batch:batch_id(batch_code, factory:factory_id(name), product:product_id(id, name, sku))")
      .order("packaged_on", { ascending: false })
      .limit(8),
    sb.from("quality_test")
      .select("test_code, test_type, parameter, measured_value, unit, result, lab_name, notes, ingredient_lot:ingredient_lot_id(lot_code), finished_lot:finished_lot_id(lot_code)")
      .order("tested_at", { ascending: false })
      .limit(35),
    sb.from("ingredient").select("name, is_allergen, allergen_note").order("name"),
    sb.from("inventory")
      .select("id, quantity_on_hand, status, warehouse:warehouse_id(name), lot:finished_lot_id!inner(id, lot_code, expiry_date, status, batch:batch_id(product:product_id(id, name)))")
      .eq("status", "available")
      .gt("quantity_on_hand", 0)
      .limit(80),
    sb.from("ingredient_lot")
      .select("id, lot_code, expiry_date, status, ingredient:ingredient_id(name)")
      .order("received_date", { ascending: false, nullsFirst: false })
      .limit(120),
  ]);

  const rawNet = (networkRes.data as unknown as RawNetwork | null) ?? { nodes: [], flows: [] };
  const supRiskMap = new Map((supRiskRes.data ?? []).map((r) => [r.supplier_id, Number(r.mean_p_fail ?? 0.05)]));
  const facCapMap = new Map((facRes.data ?? []).map((f) => [f.id, Number(f.daily_capacity_units ?? 5000)]));
  const whCapMap = new Map((whRes.data ?? []).map((w) => [w.id, Number(w.capacity_units ?? 20000)]));

  const flowNodes: FlowNodeInput[] = [
    { id: "__SOURCE__", kind: "source", code: "SRC", name: "Farm Origins (S)" },
    ...rawNet.nodes.map((n) => ({
      id: n.id,
      kind: n.kind,
      code: n.code,
      name: n.name,
      capacity: n.kind === "factory" ? facCapMap.get(n.id) : n.kind === "warehouse" ? whCapMap.get(n.id) : undefined,
      riskScore: n.kind === "supplier" ? (supRiskMap.get(n.id) ?? 0.05) : 0.02,
      organicBonus: n.kind === "farm" && n.tag === "organic",
    })),
    { id: "__SINK__", kind: "sink", code: "SNK", name: "Consumer Demand (T)" },
  ];

  const nodeById = new Map(flowNodes.map((n) => [n.id, n]));
  const flowEdges: FlowEdgeInput[] = [];

  for (const n of rawNet.nodes) {
    if (n.kind === "farm") {
      flowEdges.push({ from: "__SOURCE__", to: n.id, stage: "origin", capacity: 12000, cost: n.tag === "organic" ? -1.5 : 1 });
    } else if (n.kind === "retailer") {
      flowEdges.push({ from: n.id, to: "__SINK__", stage: "demand", capacity: 9000, cost: 1 });
    }
  }

  for (const f of rawNet.flows) {
    const src = nodeById.get(f.from);
    const dst = nodeById.get(f.to);
    if (!src || !dst) continue;
    const rawCap = Math.max(400, Math.round(Number(f.volume || 800)));
    const cap = dst.capacity ? Math.min(rawCap, Math.round(dst.capacity * 0.45)) : rawCap;
    const pFail = Math.min(0.85, Math.max(0.01, dst.riskScore ?? src.riskScore ?? 0.04));
    // Negative log-reliability weight + organic/high-trust rebate (exercises Bellman-Ford negative edges)
    const rebate = src.organicBonus ? -2.0 : 0;
    const weight = Math.round((-Math.log(1 - pFail) * 10 + 2.5 + rebate) * 100) / 100;
    flowEdges.push({ from: f.from, to: f.to, stage: f.stage, capacity: cap, cost: weight });
  }

  // Member 2: Passport seeds with backward trace lineage claims
  const finishedLots = flRes.data ?? [];
  const passports: PassportSeed[] = await Promise.all(
    finishedLots.slice(0, 6).map(async (fl) => {
      const { data: trace } = await sb.rpc("trace_backward", { p_finished_lot_id: fl.id });
      const t = trace as unknown as { inputs?: { lot_code: string; ingredient_name: string; farm_district: string; certification: string }[] } | null;
      const inputs = (t?.inputs ?? []).slice(0, 4);
      const claims: { label: string; value: string }[] = [
        { label: "Finished Lot", value: fl.lot_code },
        { label: "Product", value: `${fl.batch?.product?.name ?? "Product"} (${fl.batch?.product?.sku ?? "SKU"})` },
        { label: "Batch & Factory", value: `${fl.batch?.batch_code ?? "PB"} @ ${fl.batch?.factory?.name ?? "Factory"}` },
        { label: "Packaged / Expiry", value: `${fl.packaged_on} -> ${fl.expiry_date}` },
        ...inputs.map((inp) => ({
          label: `Origin: ${inp.ingredient_name}`,
          value: `${inp.lot_code} · ${inp.farm_district} (${inp.certification})`,
        })),
      ];
      return {
        id: fl.id,
        lotCode: fl.lot_code,
        productName: fl.batch?.product?.name ?? "Product",
        sku: fl.batch?.product?.sku ?? "",
        status: fl.status,
        packagedOn: fl.packaged_on,
        expiryDate: fl.expiry_date,
        claims,
      };
    }),
  );

  // Member 2: Real Lab Report + Allergen corpus for String Matching & Aho-Corasick
  const testLines = (testsRes.data ?? []).map((t) => {
    const lot = t.ingredient_lot?.lot_code ?? t.finished_lot?.lot_code ?? "";
    const val = t.measured_value != null ? `${t.measured_value} ${t.unit ?? ""}`.trim() : t.result;
    return `[${t.test_code}] ${lot} | ${t.test_type.toUpperCase()} | ${t.parameter}: ${val} (${t.result.toUpperCase()}) · Lab: ${t.lab_name}${t.notes ? ` · Note: ${t.notes}` : ""}`;
  });
  const allergenLines = (ingRes.data ?? [])
    .filter((i) => i.is_allergen && i.allergen_note)
    .map((i) => `[ALLERGEN] ${i.name}: ${i.allergen_note}`);
  const labCorpusText = [...testLines, ...allergenLines].join("\n");

  const lotCodes = (testsRes.data ?? [])
    .map((t) => t.ingredient_lot?.lot_code ?? t.finished_lot?.lot_code)
    .filter((c): c is string => Boolean(c))
    .slice(0, 4);
  const matcherPatterns: { pattern: string; category: string }[] = [
    { pattern: "Lead", category: "Heavy Metal" },
    { pattern: "Salmonella", category: "Pathogen" },
    { pattern: "Aflatoxin", category: "Mycotoxin" },
    { pattern: "Pesticide", category: "Chemical" },
    { pattern: "E. coli", category: "Pathogen" },
    { pattern: "fail", category: "Verdict" },
    { pattern: "Milk", category: "Allergen" },
    { pattern: "Mustard", category: "Allergen" },
    { pattern: "Sesame", category: "Allergen" },
    ...lotCodes.map((c) => ({ pattern: c, category: "Lot Code" })),
  ];

  // Member 3: Inventory lots for Knapsack DP vs Greedy FEFO
  const todayMs = Date.now();
  const invRows = invRes.data ?? [];
  const productRiskMap = new Map<string, number>();
  const riskRows = riskRes.data ?? [];
  const avgRisk = riskRows.length ? riskRows.reduce((a, r) => a + Number(r.p_fail), 0) / riskRows.length : 0.08;

  const prodMap = new Map<string, string>();
  const stockLots: StockLotCandidate[] = invRows
    .filter((r) => r.lot?.batch?.product)
    .map((r, idx) => {
      const p = r.lot!.batch!.product!;
      prodMap.set(p.id, p.name);
      const expMs = new Date(r.lot!.expiry_date).getTime();
      const days = Math.max(0, Math.round((expMs - todayMs) / 86400000));
      const baseRisk = productRiskMap.get(p.id) ?? avgRisk;
      const statusPenalty = r.lot!.status === "released" ? 0 : 0.35;
      // Deterministic variance per lot so DP vs Greedy differences show clearly on real stock
      const lotRisk = Math.min(0.95, Math.max(0.01, baseRisk * (0.6 + ((idx * 37) % 100) / 80) + statusPenalty));
      return {
        id: r.id,
        lotCode: r.lot!.lot_code,
        productName: p.name,
        warehouseName: r.warehouse?.name ?? "Warehouse",
        quantity: r.quantity_on_hand,
        daysToExpiry: days,
        riskScore: Math.round(lotRisk * 1000) / 1000,
      };
    });

  // Member 3: Weighted Interval Scheduling jobs built from top risk-scored lots
  const sortedRisks = [...riskRows].sort((a, b) => Number(b.p_fail) - Number(a.p_fail)).slice(0, 14);
  const inspectionJobs: InspectionJob[] = sortedRisks.map((r, idx) => {
    const startHour = (idx * 2) % 16;
    const duration = 2 + (idx % 4);
    return {
      id: r.lot_id,
      lotCode: r.lot_code,
      ingredient: r.ingredient,
      startHour,
      endHour: startHour + duration,
      riskWeight: Math.round(Number(r.p_fail) * 1000) / 10,
    };
  });

  // Member 3: Sortable lots for LSD Radix Sort
  const riskByLotId = new Map(riskRows.map((r) => [r.lot_id, Number(r.p_fail)]));
  const sortableLots: SortableLot[] = (ilRes.data ?? []).map((il) => {
    const expDays = Math.max(0, Math.min(9999, Math.round((new Date(il.expiry_date).getTime() - todayMs) / 86400000)));
    const pFail = riskByLotId.get(il.id) ?? 0.05;
    const riskBucket = Math.round((1 - pFail) * 1000); // lower = higher priority
    return {
      id: il.id,
      lotCode: il.lot_code,
      ingredient: il.ingredient?.name ?? "Ingredient",
      compositeKey: riskBucket * 10000 + expDays,
      riskPct: Math.round(pFail * 1000) / 10,
      expiryDays: expDays,
    };
  });

  return {
    flowNodes,
    flowEdges,
    passports,
    labCorpusText,
    matcherPatterns,
    stockLots,
    products: [...prodMap.entries()].map(([id, name]) => ({ id, name })),
    inspectionJobs,
    sortableLots,
    summary: {
      nodesCount: rawNet.nodes.length,
      edgesCount: rawNet.flows.length,
      lotsCount: sortableLots.length,
      testsCount: (testsRes.data ?? []).length,
    },
  };
}

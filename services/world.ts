import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createPublicClient } from "@/lib/supabase/public";
import type { Contamination, Network, NodeKind } from "@/features/world/types";

/* All functions run as the signed-in user (RLS), except getPublicNetwork which uses the restricted anon function. */

export async function getNetwork(): Promise<Network> {
  const sb = await createClient();
  const { data, error } = await sb.rpc("supply_network");
  if (error) throw new Error(error.message);
  return data as unknown as Network;
}

export async function getPublicNetwork(): Promise<Network | null> {
  "use cache";
  const { data, error } = await createPublicClient().rpc("public_supply_network");
  if (error || !data) return null;
  return data as unknown as Network;
}

/** Ingredient lots worth simulating: quarantined (contaminated) first, then recently consumed lots. */
export async function listContaminationCandidates() {
  const sb = await createClient();
  const { data } = await sb.from("ingredient_lot")
    .select("id, lot_code, status, received_date, ingredient:ingredient_id(name), supplier:supplier_id(name), batch_input!inner(batch_id)")
    .order("received_date", { ascending: false }).limit(400);
  const seen = new Set<string>();
  const rows = (data ?? []).filter((l) => !seen.has(l.id) && seen.add(l.id)).map((l) => ({
    id: l.id, code: l.lot_code, status: l.status, ingredient: l.ingredient?.name ?? "", supplier: l.supplier?.name ?? "",
  }));
  return [...rows.filter((r) => r.status === "quarantined"), ...rows.filter((r) => r.status !== "quarantined")].slice(0, 60);
}

type Impact = {
  batches: { id: string; batch_code: string; product_name: string; factory_name: string }[];
  finished_lots: { id: string }[];
  inventory: { warehouse_id: string; quantity_on_hand: number }[];
  shipments: { shipment_id: string; retailer_id: string }[];
  totals: Contamination["totals"];
};

export async function getContamination(ingredientLotId: string): Promise<Contamination | null> {
  const sb = await createClient();
  const { data: lot } = await sb.from("ingredient_lot")
    .select("id, lot_code, status, farm_id, supplier_id, factory_id, ingredient:ingredient_id(name)")
    .eq("id", ingredientLotId).maybeSingle();
  if (!lot) return null;
  const { data: raw, error } = await sb.rpc("recall_impact", { p_source_type: "ingredient_lot", p_source_id: ingredientLotId });
  if (error || !raw) return null;
  const impact = raw as unknown as Impact;

  const batchIds = impact.batches.map((b) => b.id);
  const shipmentIds = [...new Set(impact.shipments.map((s) => s.shipment_id))];
  const lotIds = impact.finished_lots.map((l) => l.id);
  const [{ data: batches }, { data: ships }, { data: stockRows }] = await Promise.all([
    batchIds.length ? sb.from("production_batch").select("id, factory_id").in("id", batchIds) : Promise.resolve({ data: [] as { id: string; factory_id: string }[] }),
    shipmentIds.length ? sb.from("shipment").select("id, origin_warehouse_id, retailer_id").in("id", shipmentIds) : Promise.resolve({ data: [] as { id: string; origin_warehouse_id: string; retailer_id: string }[] }),
    lotIds.length ? sb.from("inventory").select("warehouse_id, finished_lot_id").in("finished_lot_id", lotIds) : Promise.resolve({ data: [] as { warehouse_id: string; finished_lot_id: string }[] }),
  ]);
  const factories = [...new Set((batches ?? []).map((b) => b.factory_id))];
  const warehouses = [...new Set([...(stockRows ?? []).map((r) => r.warehouse_id), ...(ships ?? []).map((s) => s.origin_warehouse_id)])];
  const retailers = [...new Set((ships ?? []).map((s) => s.retailer_id))];

  const flows: Contamination["flows"] = [
    { from: lot.farm_id, to: lot.supplier_id },
    { from: lot.supplier_id, to: lot.factory_id },
    ...factories.flatMap((f) => warehouses.map((w) => ({ from: f, to: w }))),
    ...[...new Set((ships ?? []).map((s) => `${s.origin_warehouse_id}>${s.retailer_id}`))].map((k) => {
      const [from, to] = k.split(">"); return { from, to };
    }),
  ];
  return {
    lot: { id: lot.id, code: lot.lot_code, ingredient: lot.ingredient?.name ?? "", status: lot.status },
    waves: [[lot.farm_id], [lot.supplier_id], factories, warehouses, retailers],
    flows,
    totals: impact.totals,
  };
}

/** A real farm → shop journey for the product orb: the latest delivered Basmati Pulao Kit shipment (scenario 1). */
export async function getJourney() {
  const sb = await createClient();
  const { data } = await sb.from("shipment_item")
    .select("shipment:shipment_id!inner(id, shipment_code, status, origin_warehouse_id, retailer_id, delivered_at), lot:finished_lot_id!inner(lot_code, batch:batch_id!inner(id, batch_code, factory_id, product:product_id!inner(name, sku), batch_input(lot:ingredient_lot_id(lot_code, farm_id, supplier_id, ingredient:ingredient_id(name)))))")
    .eq("shipment.status", "delivered").eq("lot.batch.product.sku", "FT-STP-001")
    .order("shipment(delivered_at)", { ascending: false }).limit(1);
  const row = data?.[0];
  if (!row?.shipment || !row.lot?.batch) return null;
  const input = row.lot.batch.batch_input.find((b) => b.lot?.ingredient?.name === "Basmati Rice") ?? row.lot.batch.batch_input[0];
  if (!input?.lot) return null;
  return {
    product: row.lot.batch.product?.name ?? "Product",
    steps: [
      { id: input.lot.farm_id, label: `${input.lot.ingredient?.name} harvested`, code: input.lot.lot_code },
      { id: input.lot.supplier_id, label: "Collected by supplier", code: input.lot.lot_code },
      { id: row.lot.batch.factory_id, label: "Processed into product", code: row.lot.batch.batch_code },
      { id: row.shipment.origin_warehouse_id, label: "Stored in warehouse", code: row.lot.lot_code },
      { id: row.shipment.retailer_id, label: "Delivered to shop", code: row.shipment.shipment_code },
    ],
  };
}
export type Journey = NonNullable<Awaited<ReturnType<typeof getJourney>>>;

export type NodeDetail = {
  kind: NodeKind; title: string; subtitle: string; href: string;
  stats: { label: string; value: string }[];
  list: { title: string; items: { label: string; sub: string; href?: string }[] };
};

const n = (v: unknown) => new Intl.NumberFormat("en-IN").format(Math.round(Number(v ?? 0)));

export async function getNodeDetail(kind: NodeKind, id: string): Promise<NodeDetail | null> {
  const sb = await createClient();
  if (kind === "farm") {
    const { data: f } = await sb.from("farm").select("name, district, certification, area_hectares").eq("id", id).maybeSingle();
    if (!f) return null;
    const { data: lots } = await sb.from("ingredient_lot").select("id, lot_code, status, received_date, ingredient:ingredient_id(name), supplier:supplier_id(name)")
      .eq("farm_id", id).order("received_date", { ascending: false, nullsFirst: false }).limit(6);
    const { count } = await sb.from("ingredient_lot").select("id", { count: "exact", head: true }).eq("farm_id", id);
    return { kind, title: f.name, subtitle: `${f.district} · ${f.certification} · ${f.area_hectares} ha`, href: `/app/farms/${id}`,
      stats: [{ label: "Ingredient lots", value: n(count) }, { label: "Certification", value: f.certification }],
      list: { title: "Latest harvests", items: (lots ?? []).map((l) => ({ label: `${l.ingredient?.name} · ${l.lot_code}`, sub: `${l.supplier?.name} · ${l.status}`, href: `/app/ingredient-lots/${l.id}` })) } };
  }
  if (kind === "supplier") {
    const { data: s } = await sb.from("v_supplier_performance").select("*").eq("supplier_id", id).maybeSingle();
    const { data: sup } = await sb.from("supplier").select("name, city").eq("id", id).maybeSingle();
    if (!sup) return null;
    return { kind, title: sup.name, subtitle: sup.city, href: `/app/suppliers/${id}`,
      stats: [{ label: "Reliability score", value: s ? String(s.score) : "—" }, { label: "Lots", value: n(s?.lots) },
              { label: "Failed tests", value: n(s?.failed_tests) }, { label: "Late deliveries", value: n(s?.late_deliveries) }],
      list: { title: "Score penalties", items: s ? [
        { label: "Quality", sub: `−${s.quality_penalty}` }, { label: "Rejections", sub: `−${s.rejection_penalty}` },
        { label: "Delays", sub: `−${s.delay_penalty}` }, { label: "Quantity gaps", sub: `−${s.discrepancy_penalty}` }] : [] } };
  }
  if (kind === "factory") {
    const { data: f } = await sb.from("factory").select("name, city, daily_capacity_units").eq("id", id).maybeSingle();
    if (!f) return null;
    const { data: b } = await sb.from("v_production_batch_history").select("id, batch_code, product_name, produced_units, status, started_at")
      .eq("factory_id", id).order("started_at", { ascending: false }).limit(6);
    const { count } = await sb.from("production_batch").select("id", { count: "exact", head: true }).eq("factory_id", id);
    return { kind, title: f.name, subtitle: `${f.city} · capacity ${n(f.daily_capacity_units)} units/day`, href: `/app/production?factory=${id}`,
      stats: [{ label: "Batches run", value: n(count) }, { label: "Daily capacity", value: n(f.daily_capacity_units) }],
      list: { title: "Recent production", items: (b ?? []).map((x) => ({ label: `${x.product_name}`, sub: `${x.batch_code} · ${n(x.produced_units)} units · ${x.status}`, href: `/app/production/${x.id}` })) } };
  }
  if (kind === "warehouse") {
    const { data: w } = await sb.from("v_warehouse_inventory_summary").select("*").eq("warehouse_id", id).maybeSingle();
    if (!w) return null;
    const { data: s } = await sb.from("v_shipment_tracking").select("id, shipment_code, retailer_name, status, units")
      .eq("warehouse_id", id).order("planned_dispatch_at", { ascending: false }).limit(5);
    return { kind, title: w.name ?? "Warehouse", subtitle: `${w.city} · ${w.storage_type} storage`, href: `/app/warehouses/${id}`,
      stats: [{ label: "Units on hand", value: n(w.units_on_hand) }, { label: "Utilisation", value: `${w.utilisation_pct}%` },
              { label: "On hold", value: n(w.units_on_hold) }, { label: "Quarantined", value: n(w.units_quarantined) }],
      list: { title: "Latest shipments", items: (s ?? []).map((x) => ({ label: `${x.shipment_code} → ${x.retailer_name}`, sub: `${n(x.units)} units · ${x.status}`, href: `/app/shipments/${x.id}` })) } };
  }
  const { data: r } = await sb.from("retailer").select("name, city, retailer_type").eq("id", id).maybeSingle();
  if (!r) return null;
  const { data: s } = await sb.from("v_shipment_tracking").select("id, shipment_code, warehouse_name, status, units, has_temperature_excursion")
    .eq("retailer_id", id).order("planned_dispatch_at", { ascending: false }).limit(5);
  const { count } = await sb.from("shipment").select("id", { count: "exact", head: true }).eq("retailer_id", id);
  return { kind, title: r.name, subtitle: `${r.city} · ${r.retailer_type}`, href: `/app/retailers/${id}`,
    stats: [{ label: "Shipments received", value: n(count) }, { label: "Type", value: r.retailer_type }],
    list: { title: "Latest deliveries", items: (s ?? []).map((x) => ({ label: `${x.shipment_code} from ${x.warehouse_name}`, sub: `${n(x.units)} units · ${x.status}${x.has_temperature_excursion ? " · cold-chain breach" : ""}`, href: `/app/shipments/${x.id}` })) } };
}

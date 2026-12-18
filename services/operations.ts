import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/* Operational reads. Each runs as the signed-in user, so RLS scopes every result. */

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export async function listWarehouseOptions() {
  const sb = await createClient();
  const { data } = await sb.from("warehouse").select("id, name, warehouse_code, storage_type").eq("is_active", true).order("warehouse_code");
  return data ?? [];
}

export async function listOptions() {
  const sb = await createClient();
  const [ing, sup, farm, fac, prod, wh, ret] = await Promise.all([
    sb.from("ingredient").select("id, name, ingredient_code, unit").order("name"),
    sb.from("supplier").select("id, name, supplier_code").eq("status", "active").order("name"),
    sb.from("farm").select("id, name, farm_code").order("name"),
    sb.from("factory").select("id, name, factory_code").eq("is_active", true).order("factory_code"),
    sb.from("product").select("id, name, sku, shelf_life_days, storage_condition").eq("is_active", true).order("name"),
    sb.from("warehouse").select("id, name, warehouse_code, storage_type").eq("is_active", true).order("warehouse_code"),
    sb.from("retailer").select("id, name, retailer_code").order("name"),
  ]);
  return { ingredients: ing.data ?? [], suppliers: sup.data ?? [], farms: farm.data ?? [], factories: fac.data ?? [],
           products: prod.data ?? [], warehouses: wh.data ?? [], retailers: ret.data ?? [] };
}

/* ---------------- ingredient lots ---------------- */
export async function listIngredientLots() {
  const sb = await createClient();
  const { data, error } = await sb.from("ingredient_lot")
    .select("id, lot_code, status, harvest_date, promised_date, received_date, expiry_date, quantity_ordered, quantity_received, ingredient:ingredient_id(id, name, unit), supplier:supplier_id(id, name), farm:farm_id(id, name), factory:factory_id(id, name), batch_input(quantity_used)")
    .order("promised_date", { ascending: false });
  fail(error);
  return (data ?? []).map(({ batch_input, ...l }) => ({
    ...l, remaining: Number(l.quantity_received) - batch_input.reduce((a, b) => a + Number(b.quantity_used), 0),
  }));
}

export async function getIngredientLot(id: string) {
  const sb = await createClient();
  const { data: lot } = await sb.from("ingredient_lot")
    .select("*, ingredient:ingredient_id(id, name, unit, is_allergen, allergen_note), supplier:supplier_id(id, name, supplier_code), farm:farm_id(id, name, district, certification), factory:factory_id(id, name)")
    .eq("id", id).maybeSingle();
  if (!lot) notFound();
  const [{ data: uses }, { data: tests }, { data: remaining }] = await Promise.all([
    sb.from("batch_input").select("quantity_used, batch:batch_id(id, batch_code, started_at, status, product:product_id(id, name))").eq("ingredient_lot_id", id),
    sb.from("quality_test").select("*").eq("ingredient_lot_id", id).order("tested_at", { ascending: false }),
    sb.rpc("ingredient_lot_remaining", { p_lot_id: id }),
  ]);
  return { lot, uses: uses ?? [], tests: tests ?? [], remaining: Number(remaining ?? 0) };
}

/** Accepted, unexpired lots with stock left — candidates for a new production batch. */
export async function listConsumableLots() {
  const sb = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await sb.from("ingredient_lot")
    .select("id, lot_code, factory_id, expiry_date, quantity_received, ingredient:ingredient_id(name, unit), batch_input(quantity_used)")
    .eq("status", "accepted").gte("expiry_date", today).order("expiry_date");
  return (data ?? []).map(({ batch_input, ...l }) => ({
    id: l.id, lot_code: l.lot_code, factory_id: l.factory_id, expiry_date: l.expiry_date,
    ingredient: l.ingredient?.name ?? "", unit: l.ingredient?.unit ?? "",
    remaining: Number(l.quantity_received) - batch_input.reduce((a, b) => a + Number(b.quantity_used), 0),
  })).filter((l) => l.remaining > 0);
}

/* ---------------- production ---------------- */
export async function listBatches(factoryId?: string) {
  const sb = await createClient();
  let q = sb.from("v_production_batch_history").select("*").order("started_at", { ascending: false });
  if (factoryId) q = q.eq("factory_id", factoryId);
  const { data, error } = await q;
  fail(error);
  return data ?? [];
}

export async function getBatch(id: string) {
  const sb = await createClient();
  const { data: batch } = await sb.from("v_production_batch_history").select("*").eq("id", id).maybeSingle();
  if (!batch) notFound();
  const [{ data: inputs }, { data: lots }, { data: recon }] = await Promise.all([
    sb.from("batch_input").select("quantity_used, added_at, lot:ingredient_lot_id(id, lot_code, status, ingredient:ingredient_id(name, unit), supplier:supplier_id(id, name), farm:farm_id(id, name))").eq("batch_id", id),
    sb.from("finished_lot").select("id, lot_code, quantity_units, packaged_on, expiry_date, status, inventory(quantity_on_hand, warehouse:warehouse_id(id, name))").eq("batch_id", id).order("lot_code"),
    sb.rpc("batch_reconciliation", { p_batch_id: id }),
  ]);
  return { batch, inputs: inputs ?? [], lots: lots ?? [], recon: recon as null | Record<string, number | string> };
}

/* ---------------- finished lots ---------------- */
export async function listFinishedLots() {
  const sb = await createClient();
  const { data, error } = await sb.from("finished_lot")
    .select("id, lot_code, quantity_units, packaged_on, expiry_date, status, batch:batch_id(id, batch_code, product:product_id(id, name, sku), factory:factory_id(name)), inventory(quantity_on_hand)")
    .order("packaged_on", { ascending: false });
  fail(error);
  return (data ?? []).map(({ inventory, ...l }) => ({ ...l, on_hand: inventory.reduce((a, i) => a + i.quantity_on_hand, 0) }));
}

export async function getFinishedLot(id: string) {
  const sb = await createClient();
  const { data: lot } = await sb.from("finished_lot")
    .select("*, batch:batch_id(id, batch_code, started_at, completed_at, supervisor_name, product:product_id(id, name, sku, category, storage_condition), factory:factory_id(id, name, city))")
    .eq("id", id).maybeSingle();
  if (!lot) notFound();
  const [{ data: stock }, { data: tests }, { data: shipped }, { data: recalls }] = await Promise.all([
    sb.from("inventory").select("id, quantity_on_hand, status, warehouse:warehouse_id(id, name)").eq("finished_lot_id", id),
    sb.from("quality_test").select("*").eq("finished_lot_id", id).order("tested_at", { ascending: false }),
    sb.from("shipment_item").select("quantity_units, shipment:shipment_id(id, shipment_code, status, dispatched_at, delivered_at, retailer:retailer_id(id, name))").eq("finished_lot_id", id),
    sb.from("recall_lot").select("units_at_recall, units_recovered, action_status, recall:recall_id(id, recall_code, title, status, severity)").eq("finished_lot_id", id),
  ]);
  return { lot, stock: stock ?? [], tests: tests ?? [], shipped: shipped ?? [], recalls: recalls ?? [] };
}

/* ---------------- quality ---------------- */
export async function listQualityTests() {
  const sb = await createClient();
  const { data, error } = await sb.from("quality_test")
    .select("id, test_code, test_type, parameter, measured_value, unit, lower_limit, upper_limit, result, lab_name, inspector_name, tested_at, ingredient_lot:ingredient_lot_id(id, lot_code, ingredient:ingredient_id(name)), finished_lot:finished_lot_id(id, lot_code, batch:batch_id(product:product_id(name)))")
    .order("tested_at", { ascending: false });
  fail(error);
  return (data ?? []).map((t) => ({
    ...t,
    subject_type: t.ingredient_lot ? "Ingredient lot" : "Finished lot",
    subject_id: t.ingredient_lot?.id ?? t.finished_lot?.id ?? "",
    subject_code: t.ingredient_lot?.lot_code ?? t.finished_lot?.lot_code ?? "",
    subject_name: t.ingredient_lot?.ingredient?.name ?? t.finished_lot?.batch?.product?.name ?? "",
  }));
}

export async function getQualityTest(id: string) {
  const sb = await createClient();
  const { data: test } = await sb.from("quality_test")
    .select("*, ingredient_lot:ingredient_lot_id(id, lot_code, status, ingredient:ingredient_id(name), supplier:supplier_id(id, name)), finished_lot:finished_lot_id(id, lot_code, status, batch:batch_id(id, batch_code, product:product_id(id, name))), recorder:recorded_by(full_name)")
    .eq("id", id).maybeSingle();
  if (!test) notFound();
  const { data: recalls } = await sb.from("recall").select("id, recall_code, title, status").eq("quality_test_id", id);
  return { test, recalls: recalls ?? [] };
}

export async function getQualityByType(from?: string, to?: string) {
  const sb = await createClient();
  let q = sb.from("quality_test").select("test_type, result").neq("result", "pending");
  if (from) q = q.gte("tested_at", from);
  if (to) q = q.lte("tested_at", `${to}T23:59:59Z`);
  const { data } = await q;
  const m = new Map<string, { tests: number; fails: number }>();
  for (const t of data ?? []) {
    const v = m.get(t.test_type) ?? { tests: 0, fails: 0 };
    v.tests++; if (t.result === "fail") v.fails++;
    m.set(t.test_type, v);
  }
  return [...m].map(([type, v]) => ({ type, ...v, rate: v.tests ? (100 * v.fails) / v.tests : 0 })).sort((a, b) => b.rate - a.rate);
}

export async function listTestSubjects() {
  const sb = await createClient();
  const [il, fl] = await Promise.all([
    sb.from("ingredient_lot").select("id, lot_code, ingredient:ingredient_id(name)").neq("status", "pending").order("lot_code", { ascending: false }).limit(400),
    sb.from("finished_lot").select("id, lot_code, batch:batch_id(product:product_id(name))").order("lot_code", { ascending: false }).limit(400),
  ]);
  return {
    ingredientLots: (il.data ?? []).map((l) => ({ value: l.id, label: `${l.lot_code} · ${l.ingredient?.name ?? ""}` })),
    finishedLots: (fl.data ?? []).map((l) => ({ value: l.id, label: `${l.lot_code} · ${l.batch?.product?.name ?? ""}` })),
  };
}

/* ---------------- inventory ---------------- */
export async function listInventory() {
  const sb = await createClient();
  const { data, error } = await sb.from("inventory")
    .select("id, quantity_on_hand, status, updated_at, warehouse:warehouse_id(id, name, warehouse_code), lot:finished_lot_id(id, lot_code, expiry_date, status, batch:batch_id(product:product_id(id, name, sku)))")
    .gt("quantity_on_hand", 0);
  fail(error);
  return (data ?? []).sort((a, b) => (a.lot?.expiry_date ?? "").localeCompare(b.lot?.expiry_date ?? ""));
}

export async function listMovements(limit = 300) {
  const sb = await createClient();
  const { data, error } = await sb.from("inventory_movement")
    .select("id, movement_type, quantity_delta, reason, moved_at, shipment:shipment_id(id, shipment_code), inventory:inventory_id(warehouse:warehouse_id(id, name), lot:finished_lot_id(id, lot_code))")
    .order("moved_at", { ascending: false }).limit(limit);
  fail(error);
  return data ?? [];
}

/* ---------------- shipments ---------------- */
export async function listShipments() {
  const sb = await createClient();
  const { data, error } = await sb.from("v_shipment_tracking").select("*").order("planned_dispatch_at", { ascending: false });
  fail(error);
  return data ?? [];
}

export async function getShipment(id: string) {
  const sb = await createClient();
  const { data: shipment } = await sb.from("v_shipment_tracking").select("*").eq("id", id).maybeSingle();
  if (!shipment) notFound();
  const [{ data: items }, { data: readings }, { data: recalls }] = await Promise.all([
    sb.from("shipment_item").select("quantity_units, lot:finished_lot_id(id, lot_code, expiry_date, status, batch:batch_id(product:product_id(id, name)))").eq("shipment_id", id),
    sb.from("temperature_reading").select("recorded_at, temperature_c").eq("shipment_id", id).order("recorded_at"),
    sb.from("recall").select("id, recall_code, title, status").eq("source_shipment_id", id),
  ]);
  return { shipment, items: items ?? [], readings: readings ?? [], recalls: recalls ?? [] };
}

/** Saleable stock per product in each warehouse — drives the FEFO shipment builder. */
export async function listSaleableByWarehouse() {
  const sb = await createClient();
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await sb.from("inventory")
    .select("quantity_on_hand, warehouse_id, lot:finished_lot_id!inner(expiry_date, status, batch:batch_id(product:product_id(id, name)))")
    .eq("status", "available").gt("quantity_on_hand", 0).eq("lot.status", "released").gte("lot.expiry_date", today);
  const m = new Map<string, { warehouse_id: string; product_id: string; product: string; units: number }>();
  for (const r of data ?? []) {
    const p = r.lot?.batch?.product; if (!p) continue;
    const k = `${r.warehouse_id}:${p.id}`;
    const v = m.get(k) ?? { warehouse_id: r.warehouse_id, product_id: p.id, product: p.name, units: 0 };
    v.units += r.quantity_on_hand; m.set(k, v);
  }
  return [...m.values()];
}

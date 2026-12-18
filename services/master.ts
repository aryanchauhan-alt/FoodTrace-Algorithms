import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/* All reads run as the signed-in user; RLS decides which rows come back. */

export async function listFarms() {
  const sb = await createClient();
  const { data, error } = await sb.from("farm")
    .select("id, farm_code, name, owner_name, district, state, area_hectares, certification, latitude, longitude, created_at, ingredient_lot(count)")
    .order("farm_code");
  if (error) throw new Error(error.message);
  return data.map(({ ingredient_lot, ...f }) => ({ ...f, lots: ingredient_lot[0]?.count ?? 0 }));
}

export async function getFarm(id: string) {
  const sb = await createClient();
  const { data: farm } = await sb.from("farm").select("*").eq("id", id).maybeSingle();
  if (!farm) notFound();
  const { data: lots } = await sb.from("ingredient_lot")
    .select("id, lot_code, status, harvest_date, received_date, quantity_received, ingredient:ingredient_id(name, unit), supplier:supplier_id(id, name)")
    .eq("farm_id", id).order("received_date", { ascending: false, nullsFirst: true });
  return { farm, lots: lots ?? [] };
}

export async function listSuppliers() {
  const sb = await createClient();
  const [{ data, error }, { data: scores }] = await Promise.all([
    sb.from("supplier").select("id, supplier_code, name, city, contact_person, email, status, onboarded_on").order("supplier_code"),
    sb.from("v_supplier_performance").select("supplier_id, score, lots, failed_tests, late_deliveries"),
  ]);
  if (error) throw new Error(error.message);
  const byId = new Map((scores ?? []).map((s) => [s.supplier_id, s]));
  return data.map((s) => ({ ...s, score: byId.get(s.id)?.score ?? null, lots: byId.get(s.id)?.lots ?? 0,
                            failed_tests: byId.get(s.id)?.failed_tests ?? 0, late: byId.get(s.id)?.late_deliveries ?? 0 }));
}

export async function getSupplier(id: string) {
  const sb = await createClient();
  const { data: supplier } = await sb.from("supplier").select("*").eq("id", id).maybeSingle();
  if (!supplier) notFound();
  const [{ data: score }, { data: lots }] = await Promise.all([
    sb.from("v_supplier_performance").select("*").eq("supplier_id", id).maybeSingle(),
    sb.from("ingredient_lot")
      .select("id, lot_code, status, promised_date, received_date, quantity_ordered, quantity_received, ingredient:ingredient_id(name, unit), farm:farm_id(id, name), factory:factory_id(name)")
      .eq("supplier_id", id).order("promised_date", { ascending: false }),
  ]);
  return { supplier, score, lots: lots ?? [] };
}

export async function listIngredients() {
  const sb = await createClient();
  const { data, error } = await sb.from("ingredient")
    .select("id, ingredient_code, name, category, unit, is_allergen, allergen_note, storage_condition, created_at, ingredient_lot(count)")
    .order("ingredient_code");
  if (error) throw new Error(error.message);
  return data.map(({ ingredient_lot, ...i }) => ({ ...i, lots: ingredient_lot[0]?.count ?? 0 }));
}

export async function getIngredient(id: string) {
  const sb = await createClient();
  const { data: ingredient } = await sb.from("ingredient").select("*").eq("id", id).maybeSingle();
  if (!ingredient) notFound();
  const { data: lots } = await sb.from("ingredient_lot")
    .select("id, lot_code, status, received_date, expiry_date, quantity_received, supplier:supplier_id(id, name), farm:farm_id(id, name), factory:factory_id(name), batch_input(quantity_used, batch:batch_id(product:product_id(id, name)))")
    .eq("ingredient_id", id).order("received_date", { ascending: false, nullsFirst: true });
  const products = new Map<string, string>();
  for (const l of lots ?? []) for (const bi of l.batch_input) if (bi.batch?.product) products.set(bi.batch.product.id, bi.batch.product.name);
  return {
    ingredient,
    lots: (lots ?? []).map(({ batch_input, ...l }) => ({ ...l, consumed: batch_input.reduce((a, b) => a + Number(b.quantity_used), 0) })),
    products: [...products].map(([pid, name]) => ({ id: pid, name })),
  };
}

export async function listProducts() {
  const sb = await createClient();
  const [{ data, error }, { data: stock }] = await Promise.all([
    sb.from("product").select("id, sku, name, category, net_quantity, net_unit, shelf_life_days, storage_condition, min_stock_units, is_active, created_at").order("sku"),
    sb.rpc("inventory_by_product"),
  ]);
  if (error) throw new Error(error.message);
  const byId = new Map((stock ?? []).map((s) => [s.product_id, s]));
  return data.map((p) => ({ ...p, available: Number(byId.get(p.id)?.available ?? 0), on_hold: Number(byId.get(p.id)?.on_hold ?? 0),
                            quarantined: Number(byId.get(p.id)?.quarantined ?? 0) }));
}

export async function getProduct(id: string) {
  const sb = await createClient();
  const { data: product } = await sb.from("product").select("*").eq("id", id).maybeSingle();
  if (!product) notFound();
  const [{ data: batches }, { data: stock }] = await Promise.all([
    sb.from("v_production_batch_history").select("*").eq("product_id", id).order("started_at", { ascending: false }),
    sb.from("inventory")
      .select("id, quantity_on_hand, status, warehouse:warehouse_id(id, name), lot:finished_lot_id!inner(id, lot_code, expiry_date, status, batch:batch_id!inner(product_id))")
      .eq("lot.batch.product_id", id).gt("quantity_on_hand", 0),
  ]);
  return { product, batches: batches ?? [], stock: stock ?? [] };
}

export async function listWarehouses() {
  const sb = await createClient();
  const [{ data, error }, { data: meta }] = await Promise.all([
    sb.from("v_warehouse_inventory_summary").select("*").order("warehouse_code"),
    sb.from("warehouse").select("id, created_at"),
  ]);
  if (error) throw new Error(error.message);
  const createdById = new Map((meta ?? []).map((w) => [w.id, w.created_at]));
  return data.map((w) => ({ ...w, created_at: w.warehouse_id ? createdById.get(w.warehouse_id) ?? null : null }));
}

export async function getWarehouse(id: string) {
  const sb = await createClient();
  const { data: warehouse } = await sb.from("warehouse").select("*").eq("id", id).maybeSingle();
  if (!warehouse) notFound();
  const [{ data: summary }, { data: stock }, { data: shipments }] = await Promise.all([
    sb.from("v_warehouse_inventory_summary").select("*").eq("warehouse_id", id).maybeSingle(),
    sb.from("inventory")
      .select("id, quantity_on_hand, status, updated_at, lot:finished_lot_id(id, lot_code, expiry_date, status, batch:batch_id(product:product_id(name, sku)))")
      .eq("warehouse_id", id).gt("quantity_on_hand", 0),
    sb.from("v_shipment_tracking").select("*").eq("warehouse_id", id).order("planned_dispatch_at", { ascending: false }).limit(25),
  ]);
  return { warehouse, summary, stock: stock ?? [], shipments: shipments ?? [] };
}

export async function listRetailers() {
  const sb = await createClient();
  const { data, error } = await sb.from("retailer").select("id, retailer_code, name, retailer_type, city, contact_email, phone, created_at, shipment(count)").order("retailer_code");
  if (error) throw new Error(error.message);
  return data.map(({ shipment, ...r }) => ({ ...r, shipments: shipment[0]?.count ?? 0 }));
}

export async function getRetailer(id: string) {
  const sb = await createClient();
  const { data: retailer } = await sb.from("retailer").select("*").eq("id", id).maybeSingle();
  if (!retailer) notFound();
  const { data: shipments } = await sb.from("v_shipment_tracking").select("*").eq("retailer_id", id).order("planned_dispatch_at", { ascending: false });
  return { retailer, shipments: shipments ?? [] };
}

export async function listFactories() {
  const sb = await createClient();
  const { data } = await sb.from("factory").select("*").order("factory_code");
  return data ?? [];
}

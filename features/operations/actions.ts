"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import {
  adjustSchema, batchSchema, finishedLotSchema, ingredientLotOrderSchema, qualityTestSchema, receiveLotSchema,
  shipmentSchema, transferSchema,
} from "@/features/operations/schemas";

/* Every action runs as the signed-in user: RLS + the transactional PL/pgSQL functions are the guardrails. */

const invalid = (issues: { path: PropertyKey[]; message: string }[]): ActionResult<never> =>
  ({ ok: false, message: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(issues) });

async function nextCode(prefix: string) {
  const sb = await createClient();
  const { data, error } = await sb.rpc("next_code", { p_prefix: prefix });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function orderIngredientLot(values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  const p = ingredientLotOrderSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { data, error } = await sb.from("ingredient_lot")
    .insert({ ...p.data, lot_code: await nextCode("IL"), status: "pending" }).select("id, lot_code").single();
  if (error) return dbError(error);
  revalidatePath("/app/ingredient-lots");
  return { ok: true, message: `Lot ${data.lot_code} ordered.`, data: { id: data.id } };
}

export async function receiveIngredientLot(lotId: string, values: Record<string, unknown>): Promise<ActionResult> {
  const p = receiveLotSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { error } = await sb.rpc("receive_ingredient_lot", {
    p_lot_id: lotId, p_received_date: p.data.received_date, p_quantity: p.data.quantity_received, p_accept: p.data.decision === "accept",
  });
  if (error) return dbError(error);
  revalidatePath("/app/ingredient-lots", "layout");
  return { ok: true, message: p.data.decision === "accept" ? "Lot received and accepted." : "Lot recorded as rejected." };
}

export async function createBatch(values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  const p = batchSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { data, error } = await sb.rpc("create_production_batch", {
    p_product_id: p.data.product_id, p_factory_id: p.data.factory_id, p_planned_units: p.data.planned_units,
    p_supervisor: p.data.supervisor_name, p_inputs: p.data.inputs, p_line_no: p.data.line_no,
  });
  if (error) return dbError(error);
  revalidatePath("/app/production", "layout");
  return { ok: true, message: "Batch created and ingredients consumed in one transaction.", data: { id: data as string } };
}

export async function packFinishedLot(batchId: string, values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  const p = finishedLotSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { data, error } = await sb.rpc("register_finished_lot", {
    p_batch_id: batchId, p_units: p.data.quantity_units, p_warehouse_id: p.data.warehouse_id, p_packaged_on: p.data.packaged_on,
    ...(p.data.expiry_date ? { p_expiry_date: p.data.expiry_date } : {}),
  });
  if (error) return dbError(error);
  revalidatePath("/app/production", "layout");
  revalidatePath("/app/finished-lots", "layout");
  return { ok: true, message: "Finished lot packed and received into the warehouse.", data: { id: data as string } };
}

export async function recordQualityTest(values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  const p = qualityTestSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const v = p.data;
  const sb = await createClient();
  const { data, error } = await sb.from("quality_test").insert({
    test_code: await nextCode("QT"),
    ingredient_lot_id: v.subject_type === "ingredient_lot" ? v.subject_id : null,
    finished_lot_id: v.subject_type === "finished_lot" ? v.subject_id : null,
    test_type: v.test_type, parameter: v.parameter, measured_value: v.measured_value ?? null, unit: v.unit || null,
    lower_limit: v.lower_limit ?? null, upper_limit: v.upper_limit ?? null,
    // with a measured value and limits the database derives pass/fail itself (trg_quality_result)
    result: (v.manual_result || "pending") as "pending" | "pass" | "fail",
    lab_name: v.lab_name, inspector_name: v.inspector_name, tested_at: new Date(v.tested_at).toISOString(), notes: v.notes || null,
  }).select("id, test_code, result").single();
  if (error) return dbError(error);
  revalidatePath("/app/quality", "layout");
  revalidatePath("/app", "layout");
  const held = data.result === "fail" ? " The tested lot has been put on hold automatically." : "";
  return { ok: true, message: `${data.test_code} recorded: ${data.result}.${held}`, data: { id: data.id } };
}

export async function releaseFinishedLot(lotId: string): Promise<ActionResult> {
  const sb = await createClient();
  const { error } = await sb.rpc("release_finished_lot", { p_finished_lot_id: lotId });
  if (error) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, message: "Lot released back to saleable stock." };
}

export async function adjustStock(inventoryId: string, values: Record<string, unknown>): Promise<ActionResult> {
  const p = adjustSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { error } = await sb.rpc("adjust_inventory", { p_inventory_id: inventoryId, p_delta: p.data.delta, p_reason: p.data.reason, p_type: p.data.kind });
  if (error) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, message: p.data.kind === "damage" ? "Damage written off." : "Stock adjusted." };
}

export async function transferStock(lotId: string, fromWarehouseId: string, values: Record<string, unknown>): Promise<ActionResult> {
  const p = transferSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const sb = await createClient();
  const { error } = await sb.rpc("transfer_inventory", {
    p_finished_lot_id: lotId, p_from_warehouse: fromWarehouseId, p_to_warehouse: p.data.to_warehouse_id, p_units: p.data.units, p_reason: p.data.reason,
  });
  if (error) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, message: `${p.data.units} units transferred.` };
}

export async function setStockStatus(inventoryId: string, status: "available" | "quarantined" | "hold"): Promise<ActionResult> {
  const sb = await createClient();
  const { error, count } = await sb.from("inventory").update({ status }, { count: "exact" }).eq("id", inventoryId);
  if (error) return dbError(error);
  if (!count) return { ok: false, message: "You can't change stock status in this warehouse." };
  revalidatePath("/app", "layout");
  return { ok: true, message: `Stock marked ${status}.` };
}

export async function createShipmentFefo(values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  const p = shipmentSchema.safeParse(values);
  if (!p.success) return invalid(p.error.issues);
  const v = p.data;
  const sb = await createClient();
  // FEFO: let the database pick the earliest-expiring saleable lots for each requested product
  const items: { finished_lot_id: string; units: number }[] = [];
  for (const line of v.lines) {
    const { data, error } = await sb.rpc("allocate_fefo", { p_product_id: line.product_id, p_warehouse_id: v.origin_warehouse_id, p_units: line.units });
    if (error) return dbError(error);
    for (const a of data ?? []) items.push({ finished_lot_id: a.finished_lot_id, units: a.allocated_units });
  }
  const { data, error } = await sb.rpc("create_shipment", {
    p_origin_warehouse_id: v.origin_warehouse_id, p_retailer_id: v.retailer_id, p_carrier: v.carrier, p_vehicle_no: v.vehicle_no,
    p_planned_dispatch_at: new Date(v.planned_dispatch_at).toISOString(), p_expected_arrival_at: new Date(v.expected_arrival_at).toISOString(),
    p_items: items, p_is_refrigerated: v.is_refrigerated,
    ...(v.is_refrigerated ? { p_min_temp_c: v.min_temp_c!, p_max_temp_c: v.max_temp_c! } : {}),
  });
  if (error) return dbError(error);
  revalidatePath("/app/shipments", "layout");
  return { ok: true, message: `Shipment planned with ${items.length} lot(s), allocated first-expired-first-out.`, data: { id: data as string } };
}

export async function dispatchShipment(id: string): Promise<ActionResult> {
  const sb = await createClient();
  const { error } = await sb.rpc("dispatch_shipment", { p_shipment_id: id });
  if (error) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, message: "Shipment dispatched — stock deducted for every lot in one transaction." };
}

export async function changeShipmentStatus(id: string, status: "delivered" | "delayed" | "in_transit" | "cancelled"): Promise<ActionResult> {
  const sb = await createClient();
  const { error } = await sb.rpc("update_shipment_status", { p_shipment_id: id, p_status: status });
  if (error) return dbError(error);
  revalidatePath("/app", "layout");
  return { ok: true, message: status === "delivered" ? "Delivery recorded." : `Shipment marked ${status.replace("_", " ")}.` };
}

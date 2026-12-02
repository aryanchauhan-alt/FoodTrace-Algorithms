import { z } from "zod";

const uuid = (msg = "Choose an option") => z.uuid(msg);
const posNum = z.coerce.number({ error: "Enter a number" }).positive("Must be greater than 0");
const posInt = z.coerce.number({ error: "Enter a number" }).int("Whole units only").positive("Must be greater than 0");
const date = z.iso.date("Pick a date");
const optNum = z.union([z.literal(""), z.coerce.number()]).transform((v) => (v === "" ? null : v)).nullable().optional();

export const ingredientLotOrderSchema = z.object({
  ingredient_id: uuid(), supplier_id: uuid(), farm_id: uuid(), factory_id: uuid(),
  harvest_date: date, promised_date: date, expiry_date: date,
  quantity_ordered: posNum, unit_cost: z.coerce.number().min(0, "Cannot be negative"),
}).refine((v) => v.expiry_date > v.harvest_date, { message: "Expiry must be after harvest", path: ["expiry_date"] });

export const receiveLotSchema = z.object({
  received_date: date,
  quantity_received: z.coerce.number({ error: "Enter a number" }).min(0),
  decision: z.enum(["accept", "reject"], { error: "Choose accept or reject" }),
});

export const batchSchema = z.object({
  factory_id: uuid(), product_id: uuid(), planned_units: posInt, supervisor_name: z.string().trim().min(2, "Required"),
  line_no: z.coerce.number().int().min(1).max(20),
  inputs: z.array(z.object({ ingredient_lot_id: uuid("Choose a lot"), quantity: posNum })).min(1, "Add at least one ingredient lot"),
});

export const finishedLotSchema = z.object({
  quantity_units: posInt, warehouse_id: uuid(), packaged_on: date, expiry_date: z.union([z.literal(""), date]).optional(),
});

export const qualityTestSchema = z.object({
  subject_type: z.enum(["ingredient_lot", "finished_lot"]),
  subject_id: uuid("Choose the lot that was tested"),
  test_type: z.enum(["microbial", "chemical", "allergen", "physical", "sensory", "moisture", "temperature"], { error: "Choose a test type" }),
  parameter: z.string().trim().min(2, "Required"),
  measured_value: optNum, unit: z.string().trim().max(20).optional(),
  lower_limit: optNum, upper_limit: optNum,
  manual_result: z.enum(["", "pending", "pass", "fail"]).optional(),
  lab_name: z.string().trim().min(2, "Required"), inspector_name: z.string().trim().min(2, "Required"),
  tested_at: z.string().min(1, "Required"), notes: z.string().trim().max(1000).optional(),
}).refine((v) => v.measured_value == null || !!v.unit, { message: "Unit is required with a measured value", path: ["unit"] })
  .refine((v) => v.lower_limit == null || v.upper_limit == null || v.lower_limit <= v.upper_limit, { message: "Lower limit exceeds upper", path: ["upper_limit"] })
  .refine((v) => v.measured_value != null || !!v.manual_result, { message: "Enter a measured value or choose a result", path: ["manual_result"] });

export const adjustSchema = z.object({
  kind: z.enum(["adjustment", "damage"]),
  delta: z.coerce.number({ error: "Enter a number" }).int("Whole units").refine((v) => v !== 0, "Cannot be zero"),
  reason: z.string().trim().min(3, "Explain the change"),
});

export const transferSchema = z.object({
  to_warehouse_id: uuid("Choose a destination"), units: posInt, reason: z.string().trim().min(3, "Required"),
});

export const shipmentSchema = z.object({
  origin_warehouse_id: uuid("Choose a warehouse"), retailer_id: uuid("Choose a retailer"),
  carrier: z.string().trim().min(2, "Required"), vehicle_no: z.string().trim().min(4, "Required"),
  planned_dispatch_at: z.string().min(1, "Required"), expected_arrival_at: z.string().min(1, "Required"),
  is_refrigerated: z.boolean(), min_temp_c: optNum, max_temp_c: optNum,
  lines: z.array(z.object({ product_id: uuid("Choose a product"), units: posInt })).min(1, "Add at least one product"),
}).refine((v) => new Date(v.expected_arrival_at) > new Date(v.planned_dispatch_at), { message: "Arrival must be after dispatch", path: ["expected_arrival_at"] })
  .refine((v) => !v.is_refrigerated || (v.min_temp_c != null && v.max_temp_c != null && v.min_temp_c < v.max_temp_c),
          { message: "Set a valid temperature range", path: ["max_temp_c"] });

import { z } from "zod";
import type { FieldSpec } from "@/components/forms/form-dialog";
import type { Database } from "@/types/database";

type E = Database["public"]["Enums"];
const opts = <T extends string>(values: readonly T[]) =>
  values.map((v) => ({ value: v, label: v.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) }));

const text = (min = 2, max = 120) => z.string().trim().min(min, "Required").max(max);
const optText = z.string().trim().max(500).transform((v) => (v === "" ? null : v)).nullable().optional();
const num = (msg = "Enter a number") => z.coerce.number({ error: msg });
const code = (prefix: string, example: string) =>
  z.string().trim().toUpperCase().regex(new RegExp(`^${prefix}-[0-9]{3,}$`), `Format ${example}`);
const enumOf = <T extends string>(values: readonly [T, ...T[]]) => z.enum(values, { error: "Choose an option" });
const bool = z.union([z.boolean(), z.literal("on"), z.literal("")]).transform((v) => v === true || v === "on");
const email = z.email("Enter a valid email").trim();

const CERT = ["organic", "gap", "conventional"] as const satisfies readonly E["farm_certification"][];
const SUP_STATUS = ["active", "suspended"] as const satisfies readonly E["supplier_status"][];
const ING_CAT = ["grain", "pulse", "spice", "dairy", "oil", "produce", "sweetener", "additive"] as const satisfies readonly E["ingredient_category"][];
const UNIT = ["kg", "l"] as const satisfies readonly E["measure_unit"][];
const STORAGE = ["ambient", "chilled", "frozen"] as const satisfies readonly E["storage_condition"][];
const PROD_CAT = ["snacks", "beverages", "dairy", "ready_meals", "staples", "condiments", "bakery"] as const satisfies readonly E["product_category"][];
const NET_UNIT = ["g", "ml"] as const satisfies readonly E["net_unit"][];
const RET_TYPE = ["supermarket", "kirana", "ecommerce", "horeca"] as const satisfies readonly E["retailer_type"][];

export const MASTER = {
  farm: {
    table: "farm", label: "Farm", plural: "Farms", path: "/app/farms",
    schema: z.object({
      farm_code: code("FRM", "FRM-012"), name: text(), owner_name: text(), village: text(), district: text(), state: text(),
      latitude: num().min(-90).max(90), longitude: num().min(-180).max(180),
      area_hectares: num().positive("Must be greater than 0"), certification: enumOf(CERT),
    }),
    fields: [
      { name: "farm_code", label: "Farm code", placeholder: "FRM-012", required: true },
      { name: "name", label: "Farm name", required: true },
      { name: "owner_name", label: "Owner", required: true },
      { name: "certification", label: "Certification", type: "select", options: opts(CERT), required: true },
      { name: "village", label: "Village", required: true },
      { name: "district", label: "District", required: true },
      { name: "state", label: "State", required: true },
      { name: "area_hectares", label: "Area (ha)", type: "number", step: "0.01", required: true },
      { name: "latitude", label: "Latitude", type: "number", step: "0.000001", required: true },
      { name: "longitude", label: "Longitude", type: "number", step: "0.000001", required: true },
    ] satisfies FieldSpec[],
  },
  supplier: {
    table: "supplier", label: "Supplier", plural: "Suppliers", path: "/app/suppliers",
    schema: z.object({
      supplier_code: code("SUP", "SUP-007"), name: text(), contact_person: text(), email, phone: text(6, 30), city: text(),
      gstin: z.string().trim().toUpperCase().regex(/^[0-9]{2}[A-Z0-9]{13}$/, "15 characters: 2 digits + 13 letters/digits"),
      status: enumOf(SUP_STATUS), onboarded_on: z.iso.date("Pick a date"),
    }),
    fields: [
      { name: "supplier_code", label: "Supplier code", placeholder: "SUP-007", required: true },
      { name: "name", label: "Company name", required: true },
      { name: "gstin", label: "GSTIN", placeholder: "99AAKCK4821F1Z3", required: true },
      { name: "status", label: "Status", type: "select", options: opts(SUP_STATUS), required: true },
      { name: "contact_person", label: "Contact person", required: true },
      { name: "email", label: "Email", type: "email", required: true },
      { name: "phone", label: "Phone", required: true },
      { name: "city", label: "City", required: true },
      { name: "onboarded_on", label: "Onboarded on", type: "date", required: true },
    ] satisfies FieldSpec[],
  },
  ingredient: {
    table: "ingredient", label: "Ingredient", plural: "Ingredients", path: "/app/ingredients",
    schema: z.object({
      ingredient_code: code("ING", "ING-015"), name: text(), category: enumOf(ING_CAT), unit: enumOf(UNIT),
      is_allergen: bool, allergen_note: optText, storage_condition: enumOf(STORAGE),
    }).refine((v) => v.is_allergen || !v.allergen_note, { message: "Only allergens carry an allergen note", path: ["allergen_note"] })
      .refine((v) => !v.is_allergen || !!v.allergen_note, { message: "Name the allergen", path: ["allergen_note"] }),
    fields: [
      { name: "ingredient_code", label: "Ingredient code", placeholder: "ING-015", required: true },
      { name: "name", label: "Name", required: true },
      { name: "category", label: "Category", type: "select", options: opts(ING_CAT), required: true },
      { name: "unit", label: "Unit", type: "select", options: opts(UNIT), required: true },
      { name: "storage_condition", label: "Storage", type: "select", options: opts(STORAGE), required: true },
      { name: "is_allergen", label: "Declared allergen", type: "checkbox" },
      { name: "allergen_note", label: "Allergen note", placeholder: "e.g. Milk", full: true },
    ] satisfies FieldSpec[],
  },
  product: {
    table: "product", label: "Product", plural: "Products", path: "/app/products",
    schema: z.object({
      sku: z.string().trim().toUpperCase().regex(/^FT-[A-Z]{2,4}-[0-9]{3}$/, "Format FT-SNK-002"), name: text(),
      category: enumOf(PROD_CAT), net_quantity: num().positive(), net_unit: enumOf(NET_UNIT),
      shelf_life_days: num().int().min(1).max(1095), storage_condition: enumOf(STORAGE),
      min_stock_units: num().int().min(0), description: z.string().trim().max(500), is_active: bool,
    }),
    fields: [
      { name: "sku", label: "SKU", placeholder: "FT-SNK-002", required: true },
      { name: "name", label: "Product name", required: true },
      { name: "category", label: "Category", type: "select", options: opts(PROD_CAT), required: true },
      { name: "storage_condition", label: "Storage", type: "select", options: opts(STORAGE), required: true },
      { name: "net_quantity", label: "Net quantity", type: "number", step: "0.01", required: true },
      { name: "net_unit", label: "Net unit", type: "select", options: opts(NET_UNIT), required: true },
      { name: "shelf_life_days", label: "Shelf life (days)", type: "number", required: true },
      { name: "min_stock_units", label: "Minimum stock (units)", type: "number", required: true },
      { name: "description", label: "Description", type: "textarea" },
      { name: "is_active", label: "Active product", type: "checkbox" },
    ] satisfies FieldSpec[],
  },
  factory: {
    table: "factory", label: "Factory", plural: "Factories", path: "/app/production",
    schema: z.object({
      factory_code: code("FAC", "FAC-004"), name: text(), city: text(),
      fssai_license: z.string().trim().regex(/^[0-9]{14}$/, "14 digits"), daily_capacity_units: num().int().positive(), is_active: bool,
    }),
    fields: [
      { name: "factory_code", label: "Factory code", placeholder: "FAC-004", required: true },
      { name: "name", label: "Name", required: true },
      { name: "city", label: "City", required: true },
      { name: "fssai_license", label: "FSSAI licence", placeholder: "14 digits", required: true },
      { name: "daily_capacity_units", label: "Daily capacity (units)", type: "number", required: true },
      { name: "is_active", label: "Active", type: "checkbox" },
    ] satisfies FieldSpec[],
  },
  warehouse: {
    table: "warehouse", label: "Warehouse", plural: "Warehouses", path: "/app/warehouses",
    schema: z.object({
      warehouse_code: code("WH", "WH-006"), name: text(), city: text(), storage_type: enumOf(STORAGE),
      capacity_units: num().int().positive(), min_temp_c: num(), max_temp_c: num(), is_active: bool,
    }).refine((v) => v.min_temp_c < v.max_temp_c, { message: "Must be above the minimum", path: ["max_temp_c"] }),
    fields: [
      { name: "warehouse_code", label: "Warehouse code", placeholder: "WH-006", required: true },
      { name: "name", label: "Name", required: true },
      { name: "city", label: "City", required: true },
      { name: "storage_type", label: "Storage type", type: "select", options: opts(STORAGE), required: true },
      { name: "capacity_units", label: "Capacity (units)", type: "number", required: true },
      { name: "min_temp_c", label: "Min temp (°C)", type: "number", step: "0.1", required: true },
      { name: "max_temp_c", label: "Max temp (°C)", type: "number", step: "0.1", required: true },
      { name: "is_active", label: "Active", type: "checkbox" },
    ] satisfies FieldSpec[],
  },
  retailer: {
    table: "retailer", label: "Retailer", plural: "Retailers", path: "/app/retailers",
    schema: z.object({
      retailer_code: code("RET", "RET-011"), name: text(), retailer_type: enumOf(RET_TYPE), city: text(),
      address: text(4, 200), contact_email: email, phone: text(6, 30),
    }),
    fields: [
      { name: "retailer_code", label: "Retailer code", placeholder: "RET-011", required: true },
      { name: "name", label: "Name", required: true },
      { name: "retailer_type", label: "Type", type: "select", options: opts(RET_TYPE), required: true },
      { name: "city", label: "City", required: true },
      { name: "address", label: "Address", full: true, required: true },
      { name: "contact_email", label: "Contact email", type: "email", required: true },
      { name: "phone", label: "Phone", required: true },
    ] satisfies FieldSpec[],
  },
} as const;

export type MasterKey = keyof typeof MASTER;
export const isMasterKey = (k: string): k is MasterKey => k in MASTER;

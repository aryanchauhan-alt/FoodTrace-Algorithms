"use client";

import Link from "next/link";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { fmtDate, fmtInt, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import type { listFarms, listIngredients, listProducts, listRetailers, listSuppliers, listWarehouses } from "@/services/master";
import { cn } from "@/lib/utils";

type Row<F extends (...a: never[]) => Promise<unknown[]>> = Awaited<ReturnType<F>>[number];

const linkCls = "font-medium hover:text-primary hover:underline underline-offset-4";

/* ---------- farms ---------- */
const farmH = columnHelper<Row<typeof listFarms>>();
const farmCols = farmH.columns([
  farmH.accessor("farm_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  farmH.accessor("name", { header: "Farm", cell: (c) => <Link className={linkCls} href={href.farm(c.row.original.id)}>{c.getValue()}</Link> }),
  farmH.accessor("owner_name", { header: "Owner" }),
  farmH.accessor("district", { header: "District" }),
  farmH.accessor("area_hectares", { header: "Area (ha)", cell: (c) => fmtNum(c.getValue()) }),
  farmH.accessor("certification", { header: "Certification", cell: (c) => <StatusBadge status={c.getValue()} /> }),
  farmH.accessor("lots", { header: "Lots supplied", cell: (c) => fmtInt(c.getValue()) }),
]);
export const FarmsTable = ({ rows }: { rows: Row<typeof listFarms>[] }) => (
  <DataTable caption="Farms" data={rows} columns={farmCols} searchPlaceholder="Search farms, owners, districts…" onRowHref={(r) => href.farm(r.id)} />
);

/* ---------- suppliers ---------- */
const supH = columnHelper<Row<typeof listSuppliers>>();
export function ScorePill({ score }: { score: number | null }) {
  if (score == null) return <span className="text-muted-foreground">—</span>;
  const tone = score >= 90 ? "text-success" : score >= 75 ? "text-warning-foreground dark:text-warning" : "text-critical";
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <span className={cn("block h-full rounded-full", score >= 90 ? "bg-success" : score >= 75 ? "bg-warning" : "bg-critical")} style={{ width: `${score}%` }} />
      </span>
      <span className={cn("text-sm font-medium tabular-nums", tone)}>{fmtNum(score)}</span>
    </span>
  );
}
const supCols = supH.columns([
  supH.accessor("supplier_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  supH.accessor("name", { header: "Supplier", cell: (c) => <Link className={linkCls} href={href.supplier(c.row.original.id)}>{c.getValue()}</Link> }),
  supH.accessor("city", { header: "City" }),
  supH.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
  supH.accessor("lots", { header: "Lots", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("failed_tests", { header: "Failed tests", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("late", { header: "Late deliveries", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("score", { header: "Reliability", cell: (c) => <ScorePill score={c.getValue() == null ? null : Number(c.getValue())} /> }),
]);
export const SuppliersTable = ({ rows }: { rows: Row<typeof listSuppliers>[] }) => (
  <DataTable caption="Suppliers" data={rows} columns={supCols} searchPlaceholder="Search suppliers…" onRowHref={(r) => href.supplier(r.id)} />
);

/* ---------- ingredients ---------- */
const ingH = columnHelper<Row<typeof listIngredients>>();
const ingCols = ingH.columns([
  ingH.accessor("ingredient_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  ingH.accessor("name", { header: "Ingredient", cell: (c) => <Link className={linkCls} href={href.ingredient(c.row.original.id)}>{c.getValue()}</Link> }),
  ingH.accessor("category", { header: "Category", cell: (c) => humanize(c.getValue()) }),
  ingH.accessor("unit", { header: "Unit" }),
  ingH.accessor("storage_condition", { header: "Storage", cell: (c) => humanize(c.getValue()) }),
  ingH.accessor("allergen_note", { header: "Allergen", cell: (c) => c.getValue() ? <StatusBadge status={c.getValue()} tone="warning" /> : <span className="text-muted-foreground">None</span> }),
  ingH.accessor("lots", { header: "Lots", cell: (c) => fmtInt(c.getValue()) }),
]);
export const IngredientsTable = ({ rows }: { rows: Row<typeof listIngredients>[] }) => (
  <DataTable caption="Ingredients" data={rows} columns={ingCols} searchPlaceholder="Search ingredients…" onRowHref={(r) => href.ingredient(r.id)} />
);

/* ---------- products ---------- */
const prodH = columnHelper<Row<typeof listProducts>>();
const prodCols = prodH.columns([
  prodH.accessor("sku", { header: "SKU", cell: (c) => <Code>{c.getValue()}</Code> }),
  prodH.accessor("name", { header: "Product", cell: (c) => <Link className={linkCls} href={href.product(c.row.original.id)}>{c.getValue()}</Link> }),
  prodH.accessor("category", { header: "Category", cell: (c) => humanize(c.getValue()) }),
  prodH.accessor((r) => `${fmtNum(r.net_quantity)} ${r.net_unit}`, { id: "pack", header: "Pack" }),
  prodH.accessor("shelf_life_days", { header: "Shelf life", cell: (c) => `${c.getValue()} d` }),
  prodH.accessor("available", { header: "Saleable stock", cell: (c) => {
    const low = c.getValue() < c.row.original.min_stock_units;
    return <span className={cn("tabular-nums", low && "font-medium text-warning-foreground dark:text-warning")}>{fmtInt(c.getValue())}{low && " · low"}</span>;
  } }),
  prodH.accessor("on_hold", { header: "Held / quarantined", cell: (c) => fmtInt(c.getValue() + c.row.original.quarantined) }),
  prodH.accessor("is_active", { header: "Status", cell: (c) => <StatusBadge status={c.getValue() ? "active" : "inactive"} tone={c.getValue() ? "good" : "muted"} /> }),
]);
export const ProductsTable = ({ rows }: { rows: Row<typeof listProducts>[] }) => (
  <DataTable caption="Products" data={rows} columns={prodCols} searchPlaceholder="Search products or SKUs…" onRowHref={(r) => href.product(r.id)} />
);

/* ---------- warehouses ---------- */
const whH = columnHelper<Row<typeof listWarehouses>>();
const whCols = whH.columns([
  whH.accessor("warehouse_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  whH.accessor("name", { header: "Warehouse", cell: (c) => <Link className={linkCls} href={href.warehouse(c.row.original.warehouse_id!)}>{c.getValue()}</Link> }),
  whH.accessor("city", { header: "City" }),
  whH.accessor("storage_type", { header: "Type", cell: (c) => humanize(c.getValue()) }),
  whH.accessor("units_on_hand", { header: "On hand", cell: (c) => fmtInt(c.getValue()) }),
  whH.accessor("units_quarantined", { header: "Quarantined", cell: (c) => fmtInt(c.getValue()) }),
  whH.accessor("units_on_hold", { header: "On hold", cell: (c) => fmtInt(c.getValue()) }),
  whH.accessor("utilisation_pct", { header: "Utilisation", cell: (c) => `${fmtNum(c.getValue())}%` }),
]);
export const WarehousesTable = ({ rows }: { rows: Row<typeof listWarehouses>[] }) => (
  <DataTable caption="Warehouses" data={rows} columns={whCols} searchPlaceholder="Search warehouses…" onRowHref={(r) => href.warehouse(r.warehouse_id!)} />
);

/* ---------- retailers ---------- */
const retH = columnHelper<Row<typeof listRetailers>>();
const retCols = retH.columns([
  retH.accessor("retailer_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  retH.accessor("name", { header: "Retailer", cell: (c) => <Link className={linkCls} href={href.retailer(c.row.original.id)}>{c.getValue()}</Link> }),
  retH.accessor("retailer_type", { header: "Type", cell: (c) => humanize(c.getValue()) }),
  retH.accessor("city", { header: "City" }),
  retH.accessor("contact_email", { header: "Contact" }),
  retH.accessor("shipments", { header: "Shipments", cell: (c) => fmtInt(c.getValue()) }),
]);
export const RetailersTable = ({ rows }: { rows: Row<typeof listRetailers>[] }) => (
  <DataTable caption="Retailers" data={rows} columns={retCols} searchPlaceholder="Search retailers…" onRowHref={(r) => href.retailer(r.id)} />
);

export { fmtDate };

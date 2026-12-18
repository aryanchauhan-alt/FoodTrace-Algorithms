"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { selectClass } from "@/components/forms/form-dialog";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { fmtDate, fmtInt, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import type {
  listFactories,
  listFarms,
  listIngredients,
  listProducts,
  listRetailers,
  listSuppliers,
  listWarehouses,
} from "@/services/master";
import { cn } from "@/lib/utils";

type Row<F extends (...a: never[]) => Promise<unknown[]>> = Awaited<ReturnType<F>>[number];

const linkCls = "font-medium hover:text-primary hover:underline underline-offset-4";

function useFieldFilter<T>(rows: T[], label: string, get: (r: T) => string | null | undefined) {
  const [val, setVal] = useState("");
  const options = useMemo(() => [...new Set(rows.map(get).filter(Boolean) as string[])].sort(), [rows, get]);
  const filtered = useMemo(() => (val ? rows.filter((r) => get(r) === val) : rows), [rows, val, get]);
  const control = (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      {label}
      <select className={cn(selectClass, "h-8 w-36")} value={val} onChange={(e) => setVal(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
      </select>
    </label>
  );
  return { filtered, control };
}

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
  farmH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
]);
export function FarmsTable({ rows }: { rows: Row<typeof listFarms>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Cert", (r) => r.certification);
  return (
    <DataTable
      caption="Farms"
      data={filtered}
      columns={farmCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search farms, owners, districts…"
      onRowHref={(r) => href.farm(r.id)}
    />
  );
}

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
  supH.accessor("onboarded_on", { header: "Onboarded", cell: (c) => fmtDate(c.getValue()) }),
  supH.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
  supH.accessor("lots", { header: "Lots", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("failed_tests", { header: "Failed tests", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("late", { header: "Late deliveries", cell: (c) => fmtInt(c.getValue()) }),
  supH.accessor("score", { header: "Reliability", cell: (c) => <ScorePill score={c.getValue() == null ? null : Number(c.getValue())} /> }),
]);
export function SuppliersTable({ rows }: { rows: Row<typeof listSuppliers>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Status", (r) => r.status);
  return (
    <DataTable
      caption="Suppliers"
      data={filtered}
      columns={supCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.onboarded_on }}
      searchPlaceholder="Search suppliers…"
      onRowHref={(r) => href.supplier(r.id)}
    />
  );
}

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
  ingH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
]);
export function IngredientsTable({ rows }: { rows: Row<typeof listIngredients>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Category", (r) => r.category);
  return (
    <DataTable
      caption="Ingredients"
      data={filtered}
      columns={ingCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search ingredients…"
      onRowHref={(r) => href.ingredient(r.id)}
    />
  );
}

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
  prodH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
  prodH.accessor("is_active", { header: "Status", cell: (c) => <StatusBadge status={c.getValue() ? "active" : "inactive"} tone={c.getValue() ? "good" : "muted"} /> }),
]);
export function ProductsTable({ rows }: { rows: Row<typeof listProducts>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Category", (r) => r.category);
  return (
    <DataTable
      caption="Products"
      data={filtered}
      columns={prodCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search products or SKUs…"
      onRowHref={(r) => href.product(r.id)}
    />
  );
}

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
  whH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
]);
export function WarehousesTable({ rows }: { rows: Row<typeof listWarehouses>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Storage", (r) => r.storage_type);
  return (
    <DataTable
      caption="Warehouses"
      data={filtered}
      columns={whCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search warehouses…"
      onRowHref={(r) => href.warehouse(r.warehouse_id!)}
    />
  );
}

/* ---------- retailers & shops ---------- */
const retH = columnHelper<Row<typeof listRetailers>>();
const retCols = retH.columns([
  retH.accessor("retailer_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  retH.accessor("name", { header: "Retailer / Shop", cell: (c) => <Link className={linkCls} href={href.retailer(c.row.original.id)}>{c.getValue()}</Link> }),
  retH.accessor("retailer_type", { header: "Type", cell: (c) => humanize(c.getValue()) }),
  retH.accessor("city", { header: "City" }),
  retH.accessor("contact_email", { header: "Contact" }),
  retH.accessor("shipments", { header: "Shipments", cell: (c) => fmtInt(c.getValue()) }),
  retH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
]);
export function RetailersTable({ rows }: { rows: Row<typeof listRetailers>[] }) {
  const { filtered, control } = useFieldFilter(rows, "Type", (r) => r.retailer_type);
  return (
    <DataTable
      caption="Retailers"
      data={filtered}
      columns={retCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search retailers or shops…"
      onRowHref={(r) => href.retailer(r.id)}
    />
  );
}

/* ---------- factories ---------- */
const facH = columnHelper<Row<typeof listFactories>>();
const facCols = facH.columns([
  facH.accessor("factory_code", { header: "Code", cell: (c) => <Code>{c.getValue()}</Code> }),
  facH.accessor("name", { header: "Factory", cell: (c) => <Link className={linkCls} href={`/app/production?factory=${c.row.original.id}`}>{c.getValue()}</Link> }),
  facH.accessor("city", { header: "City" }),
  facH.accessor("daily_capacity_units", { header: "Daily capacity", cell: (c) => `${fmtInt(c.getValue())} units` }),
  facH.accessor("created_at", { header: "Added", cell: (c) => fmtDate(c.getValue()) }),
  facH.accessor("is_active", { header: "Status", cell: (c) => <StatusBadge status={c.getValue() ? "active" : "inactive"} tone={c.getValue() ? "good" : "muted"} /> }),
]);
export function FactoriesTable({ rows }: { rows: Row<typeof listFactories>[] }) {
  return (
    <DataTable
      caption="Factories"
      data={rows}
      columns={facCols}
      dateFilter={{ getDate: (r) => r.created_at }}
      searchPlaceholder="Search factories or cities…"
      onRowHref={(r) => `/app/production?factory=${r.id}`}
    />
  );
}

export { fmtDate };

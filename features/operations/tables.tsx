"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { selectClass } from "@/components/forms/form-dialog";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { daysUntil, fmtDate, fmtDateTime, fmtInt, fmtNum, fmtQty, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { cn } from "@/lib/utils";
import type {
  listBatches, listFinishedLots, listIngredientLots, listInventory, listMovements, listQualityTests, listShipments,
} from "@/services/operations";

type Row<F extends (...a: never[]) => Promise<unknown[]>> = Awaited<ReturnType<F>>[number];
const lk = "font-medium hover:text-primary hover:underline underline-offset-4";

function useStatusFilter<T>(rows: T[], get: (r: T) => string | null | undefined) {
  const [status, setStatus] = useState("");
  const options = useMemo(() => [...new Set(rows.map(get).filter(Boolean) as string[])].sort(), [rows, get]);
  const filtered = useMemo(() => (status ? rows.filter((r) => get(r) === status) : rows), [rows, status, get]);
  const control = (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      Status
      <select className={cn(selectClass, "h-8 w-40")} value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All</option>
        {options.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
      </select>
    </label>
  );
  return { filtered, control };
}

/* ingredient lots */
const ilH = columnHelper<Row<typeof listIngredientLots>>();
const ilCols = ilH.columns([
  ilH.accessor("lot_code", { header: "Lot", cell: (c) => <Link href={href.ingredientLot(c.row.original.id)} className={lk}><Code>{c.getValue()}</Code></Link> }),
  ilH.accessor((r) => r.ingredient?.name ?? "", { id: "ingredient", header: "Ingredient" }),
  ilH.accessor((r) => r.supplier?.name ?? "", { id: "supplier", header: "Supplier" }),
  ilH.accessor((r) => r.farm?.name ?? "", { id: "farm", header: "Farm" }),
  ilH.accessor((r) => r.factory?.name ?? "", { id: "factory", header: "Factory" }),
  ilH.accessor("received_date", { header: "Received", cell: (c) => c.getValue() ? fmtDate(c.getValue()) : <span className="text-muted-foreground">Due {fmtDate(c.row.original.promised_date)}</span> }),
  ilH.accessor("remaining", { header: "Remaining", cell: (c) => fmtQty(Math.max(0, c.getValue()), c.row.original.ingredient?.unit) }),
  ilH.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);
export function IngredientLotsTable({ rows }: { rows: Row<typeof listIngredientLots>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.status);
  return (
    <DataTable
      caption="Ingredient lots"
      data={filtered}
      columns={ilCols}
      toolbar={control}
      dateFilter={{
        defaultField: "received",
        fields: [
          { key: "received", label: "Received / due" },
          { key: "harvest", label: "Harvested" },
          { key: "promised", label: "Promised" },
          { key: "expiry", label: "Expiry" },
        ],
        getDate: (r, f) =>
          f === "harvest" ? r.harvest_date : f === "promised" ? r.promised_date : f === "expiry" ? r.expiry_date : (r.received_date ?? r.promised_date),
      }}
      searchPlaceholder="Search lot, ingredient, supplier, farm…"
      onRowHref={(r) => href.ingredientLot(r.id)}
    />
  );
}

/* production batches */
const bH = columnHelper<Row<typeof listBatches>>();
const bCols = bH.columns([
  bH.accessor("batch_code", { header: "Batch", cell: (c) => <Link href={href.batch(c.row.original.id!)} className={lk}><Code>{c.getValue()}</Code></Link> }),
  bH.accessor("product_name", { header: "Product" }),
  bH.accessor("factory_name", { header: "Factory" }),
  bH.accessor("started_at", { header: "Started", cell: (c) => fmtDateTime(c.getValue()) }),
  bH.accessor("input_lots", { header: "Input lots" }),
  bH.accessor("planned_units", { header: "Planned", cell: (c) => fmtInt(c.getValue()) }),
  bH.accessor("produced_units", { header: "Produced", cell: (c) => fmtInt(c.getValue()) }),
  bH.accessor("yield_pct", { header: "Yield", cell: (c) => `${fmtNum(c.getValue())}%` }),
  bH.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);
export function BatchesTable({ rows }: { rows: Row<typeof listBatches>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.status);
  return (
    <DataTable
      caption="Production batches"
      data={filtered}
      columns={bCols}
      toolbar={control}
      dateFilter={{
        defaultField: "started",
        fields: [
          { key: "started", label: "Started" },
          { key: "completed", label: "Completed" },
        ],
        getDate: (r, f) => (f === "completed" ? r.completed_at : r.started_at),
      }}
      searchPlaceholder="Search batch, product, factory…"
      onRowHref={(r) => href.batch(r.id!)}
    />
  );
}

/* finished lots */
const flH = columnHelper<Row<typeof listFinishedLots>>();
const flCols = flH.columns([
  flH.accessor("lot_code", { header: "Lot", cell: (c) => <Link href={href.finishedLot(c.row.original.id)} className={lk}><Code>{c.getValue()}</Code></Link> }),
  flH.accessor((r) => r.batch?.product?.name ?? "", { id: "product", header: "Product" }),
  flH.accessor((r) => r.batch?.batch_code ?? "", { id: "batch", header: "Batch", cell: (c) => <Code>{c.getValue()}</Code> }),
  flH.accessor("packaged_on", { header: "Packed", cell: (c) => fmtDate(c.getValue()) }),
  flH.accessor("expiry_date", { header: "Expiry", cell: (c) => {
    const d = daysUntil(c.getValue());
    return <span className={cn(d < 0 && "text-muted-foreground", d >= 0 && d <= 7 && "text-warning-foreground dark:text-warning")}>{fmtDate(c.getValue())}</span>;
  } }),
  flH.accessor("quantity_units", { header: "Units", cell: (c) => fmtInt(c.getValue()) }),
  flH.accessor("on_hand", { header: "In stock", cell: (c) => fmtInt(c.getValue()) }),
  flH.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);
export function FinishedLotsTable({ rows }: { rows: Row<typeof listFinishedLots>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.status);
  return (
    <DataTable
      caption="Finished lots"
      data={filtered}
      columns={flCols}
      toolbar={control}
      dateFilter={{
        defaultField: "packaged",
        fields: [
          { key: "packaged", label: "Packaged" },
          { key: "expiry", label: "Expiry" },
        ],
        getDate: (r, f) => (f === "expiry" ? r.expiry_date : r.packaged_on),
      }}
      searchPlaceholder="Search lot, product, batch…"
      onRowHref={(r) => href.finishedLot(r.id)}
    />
  );
}

/* quality tests */
const qH = columnHelper<Row<typeof listQualityTests>>();
const qCols = qH.columns([
  qH.accessor("test_code", { header: "Test", cell: (c) => <Link href={href.qualityTest(c.row.original.id)} className={lk}><Code>{c.getValue()}</Code></Link> }),
  qH.accessor("tested_at", { header: "Tested", cell: (c) => fmtDateTime(c.getValue()) }),
  qH.accessor("subject_code", { header: "Lot", cell: (c) => {
    const r = c.row.original;
    return <Link className={lk} href={r.subject_type === "Ingredient lot" ? href.ingredientLot(r.subject_id) : href.finishedLot(r.subject_id)}><Code>{c.getValue()}</Code></Link>;
  } }),
  qH.accessor("subject_name", { header: "Material" }),
  qH.accessor("test_type", { header: "Type", cell: (c) => humanize(c.getValue()) }),
  qH.accessor("parameter", { header: "Parameter" }),
  qH.accessor((r) => (r.measured_value == null ? "—" : `${fmtNum(r.measured_value)} ${r.unit ?? ""}`), { id: "value", header: "Value" }),
  qH.accessor((r) => (r.upper_limit != null ? `≤ ${fmtNum(r.upper_limit)}` : r.lower_limit != null ? `≥ ${fmtNum(r.lower_limit)}` : "—"), { id: "limit", header: "Limit" }),
  qH.accessor("result", { header: "Result", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);
export function QualityTable({ rows }: { rows: Row<typeof listQualityTests>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.result);
  return (
    <DataTable
      caption="Quality inspections"
      data={filtered}
      columns={qCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.tested_at }}
      searchPlaceholder="Search test, lot, parameter, lab…"
      onRowHref={(r) => href.qualityTest(r.id)}
    />
  );
}

/* inventory */
const invH = columnHelper<Row<typeof listInventory>>();
const invCols = invH.columns([
  invH.accessor((r) => r.lot?.lot_code ?? "", { id: "lot", header: "Lot", cell: (c) => <Link href={href.finishedLot(c.row.original.lot?.id ?? "")} className={lk}><Code>{c.getValue()}</Code></Link> }),
  invH.accessor((r) => r.lot?.batch?.product?.name ?? "", { id: "product", header: "Product" }),
  invH.accessor((r) => r.warehouse?.name ?? "", { id: "warehouse", header: "Warehouse", cell: (c) => <Link href={href.warehouse(c.row.original.warehouse?.id ?? "")} className={lk}>{c.getValue()}</Link> }),
  invH.accessor("quantity_on_hand", { header: "On hand", cell: (c) => fmtInt(c.getValue()) }),
  invH.accessor((r) => r.lot?.expiry_date ?? "", { id: "expiry", header: "Expiry", cell: (c) => {
    if (!c.getValue()) return "—";
    const d = daysUntil(c.getValue());
    return <span className={cn(d < 0 ? "text-critical" : d <= 7 && "text-warning-foreground dark:text-warning")}>{fmtDate(c.getValue())} · {d < 0 ? "expired" : `${d} d`}</span>;
  } }),
  invH.accessor("status", { header: "Stock", cell: (c) => <StatusBadge status={c.getValue()} /> }),
  invH.accessor((r) => r.lot?.status ?? "", { id: "lotStatus", header: "Lot", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);
export function InventoryTable({ rows }: { rows: Row<typeof listInventory>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.status);
  return (
    <DataTable
      caption="Inventory"
      data={filtered}
      columns={invCols}
      toolbar={control}
      dateFilter={{
        defaultField: "updated",
        fields: [
          { key: "updated", label: "Updated" },
          { key: "expiry", label: "Expiry" },
        ],
        getDate: (r, f) => (f === "expiry" ? r.lot?.expiry_date : r.updated_at),
      }}
      pageSize={20}
      searchPlaceholder="Search lot, product, warehouse…"
    />
  );
}

/* movements */
const mH = columnHelper<Row<typeof listMovements>>();
const mCols = mH.columns([
  mH.accessor("moved_at", { header: "When", cell: (c) => fmtDateTime(c.getValue()) }),
  mH.accessor("movement_type", { header: "Movement", cell: (c) => humanize(c.getValue()) }),
  mH.accessor((r) => r.inventory?.lot?.lot_code ?? "", { id: "lot", header: "Lot", cell: (c) => <Code>{c.getValue()}</Code> }),
  mH.accessor((r) => r.inventory?.warehouse?.name ?? "", { id: "warehouse", header: "Warehouse" }),
  mH.accessor("quantity_delta", { header: "Units", cell: (c) => (
    <span className={cn("tabular-nums font-medium", c.getValue() > 0 ? "text-success" : "text-critical")}>{c.getValue() > 0 ? "+" : ""}{fmtInt(c.getValue())}</span>) }),
  mH.accessor("reason", { header: "Reason", cell: (c) => {
    const s = c.row.original.shipment;
    return s ? <Link href={href.shipment(s.id)} className={lk}>{c.getValue()}</Link> : c.getValue() ?? "—";
  } }),
]);
export function MovementsTable({ rows }: { rows: Row<typeof listMovements>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.movement_type);
  return (
    <DataTable
      caption="Stock movement ledger"
      data={filtered}
      columns={mCols}
      toolbar={control}
      dateFilter={{ getDate: (r) => r.moved_at }}
      pageSize={20}
      searchPlaceholder="Search ledger…"
    />
  );
}

/* shipments */
const sH = columnHelper<Row<typeof listShipments>>();
const sCols = sH.columns([
  sH.accessor("shipment_code", { header: "Shipment", cell: (c) => <Link href={href.shipment(c.row.original.id!)} className={lk}><Code>{c.getValue()}</Code></Link> }),
  sH.accessor("warehouse_name", { header: "From" }),
  sH.accessor("retailer_name", { header: "To" }),
  sH.accessor((r) => r.dispatched_at ?? r.planned_dispatch_at ?? "", { id: "when", header: "Dispatch", cell: (c) => fmtDateTime(c.getValue()) }),
  sH.accessor("units", { header: "Units", cell: (c) => fmtInt(c.getValue()) }),
  sH.accessor("carrier", { header: "Carrier" }),
  sH.accessor("is_refrigerated", { header: "Cold chain", cell: (c) => {
    const r = c.row.original;
    if (!c.getValue()) return "—";
    return r.has_temperature_excursion ? <StatusBadge status="excursion" tone="critical" /> : <span className="text-xs">{r.min_temp_c}–{r.max_temp_c} °C</span>;
  } }),
  sH.accessor("status", { header: "Status", cell: (c) => (
    <span className="inline-flex gap-1"><StatusBadge status={c.getValue()} />{c.row.original.is_late && c.getValue() === "delivered" && <StatusBadge status="late" tone="warning" />}</span>) }),
]);
export function ShipmentsTable({ rows }: { rows: Row<typeof listShipments>[] }) {
  const { filtered, control } = useStatusFilter(rows, (r) => r.status);
  return (
    <DataTable
      caption="Shipments"
      data={filtered}
      columns={sCols}
      toolbar={control}
      dateFilter={{
        defaultField: "dispatch",
        fields: [
          { key: "dispatch", label: "Dispatched" },
          { key: "planned", label: "Planned" },
          { key: "delivered", label: "Delivered" },
        ],
        getDate: (r, f) =>
          f === "planned" ? r.planned_dispatch_at : f === "delivered" ? r.delivered_at : (r.dispatched_at ?? r.planned_dispatch_at),
      }}
      searchPlaceholder="Search shipment, warehouse, retailer, carrier…"
      onRowHref={(r) => href.shipment(r.id!)}
    />
  );
}

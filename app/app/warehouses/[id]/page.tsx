import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { shipmentColumns } from "@/features/shipments/shipment-columns";
import { StockRowActions } from "@/features/inventory/stock-actions";
import { daysUntil, fmtDate, fmtInt, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getWarehouse } from "@/services/master";
import { listWarehouseOptions } from "@/services/operations";

export const metadata: Metadata = { title: "Warehouse" };

async function Detail({ params }: { params: PageProps<"/app/warehouses/[id]">["params"] }) {
  const { id } = await params;
  const [{ warehouse, summary, stock, shipments }, warehouses] = await Promise.all([getWarehouse(id), listWarehouseOptions()]);
  const sorted = [...stock].sort((a, b) => (a.lot?.expiry_date ?? "").localeCompare(b.lot?.expiry_date ?? ""));
  return (
    <>
      <PageHeader title={warehouse.name} description={`${warehouse.city} · ${humanize(warehouse.storage_type)} storage ${fmtNum(warehouse.min_temp_c)}–${fmtNum(warehouse.max_temp_c)} °C`}
                  crumbs={[{ label: "Warehouses", href: "/app/warehouses" }, { label: warehouse.warehouse_code }]}
                  actions={<MasterActions entity="warehouse" record={warehouse} name={warehouse.name} />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Units on hand" value={fmtInt(summary?.units_on_hand)} />
        <MiniStat label="Available" value={fmtInt(summary?.units_available)} tone="good" />
        <MiniStat label="On hold" value={fmtInt(summary?.units_on_hold)} tone={summary?.units_on_hold ? "warning" : undefined} />
        <MiniStat label="Quarantined" value={fmtInt(summary?.units_quarantined)} tone={summary?.units_quarantined ? "critical" : undefined} />
        <MiniStat label="Utilisation" value={`${fmtNum(summary?.utilisation_pct)}%`} />
      </div>
      <Section title="Stock" description="Lots on hand, earliest expiry first (FEFO). Adjustments and transfers are written to the movement ledger." bodyClassName="p-0">
        <SimpleTable caption="Stock" rows={sorted} rowKey={(s) => s.id} empty="No stock on hand"
          columns={[
            { header: "Lot", cell: (s) => <TL href={s.lot ? href.finishedLot(s.lot.id) : null}><Code>{s.lot?.lot_code}</Code></TL> },
            { header: "Product", cell: (s) => s.lot?.batch?.product?.name },
            { header: "On hand", cell: (s) => fmtInt(s.quantity_on_hand) },
            { header: "Expiry", cell: (s) => {
              if (!s.lot) return "—";
              const d = daysUntil(s.lot.expiry_date);
              return <span className={d < 0 ? "text-critical" : d <= 7 ? "text-warning-foreground dark:text-warning" : undefined}>{fmtDate(s.lot.expiry_date)} · {d < 0 ? "expired" : `${d} d`}</span>;
            } },
            { header: "Stock status", cell: (s) => <StatusBadge status={s.status} /> },
            { header: "Lot status", cell: (s) => <StatusBadge status={s.lot?.status} /> },
            { header: "", cell: (s) => <StockRowActions inventoryId={s.id} lotId={s.lot?.id ?? ""} lotCode={s.lot?.lot_code ?? ""}
                                                        warehouseId={warehouse.id} onHand={s.quantity_on_hand} status={s.status}
                                                        warehouses={warehouses.filter((w) => w.id !== warehouse.id)} />, className: "px-4 py-1.5 text-right" },
          ]} />
      </Section>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Section title="Details">
          <KeyValues items={[
            { label: "Code", value: <Code>{warehouse.warehouse_code}</Code> }, { label: "Capacity", value: `${fmtInt(warehouse.capacity_units)} units` },
            { label: "Temperature range", value: `${fmtNum(warehouse.min_temp_c)} to ${fmtNum(warehouse.max_temp_c)} °C` },
            { label: "Status", value: <StatusBadge status={warehouse.is_active ? "active" : "inactive"} tone={warehouse.is_active ? "good" : "muted"} /> },
          ]} />
        </Section>
        <Section title="Recent outbound shipments" className="lg:col-span-2" bodyClassName="p-0">
          <SimpleTable caption="Shipments" rows={shipments} rowKey={(s) => s.id!} columns={shipmentColumns({ destination: true })} empty="No shipments" />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/warehouses/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

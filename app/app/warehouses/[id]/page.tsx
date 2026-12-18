import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { DateSimpleTable } from "@/components/data/date-simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { StockRowActions } from "@/features/inventory/stock-actions";
import { daysUntil, fmtDate, fmtDateTime, fmtInt, fmtNum, humanize } from "@/lib/format";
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
        <DateSimpleTable
          caption="Stock"
          empty="No stock on hand"
          dateFields={[
            { key: "primary", label: "Updated" },
            { key: "secondary", label: "Expiry" },
          ]}
          headers={[
            { label: "Lot" },
            { label: "Product" },
            { label: "On hand" },
            { label: "Expiry" },
            { label: "Stock status" },
            { label: "Lot status" },
            { label: "", className: "h-9 px-4" },
          ]}
          rows={sorted.map((s) => {
            const d = s.lot ? daysUntil(s.lot.expiry_date) : null;
            return {
              id: s.id,
              date: s.updated_at,
              secondaryDate: s.lot?.expiry_date,
              tr: (
                <tr key={s.id} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={s.lot ? href.finishedLot(s.lot.id) : null}><Code>{s.lot?.lot_code}</Code></TL></td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{s.lot?.batch?.product?.name}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmtInt(s.quantity_on_hand)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {!s.lot || d == null ? "—" : (
                      <span className={d < 0 ? "text-critical" : d <= 7 ? "text-warning-foreground dark:text-warning" : undefined}>
                        {fmtDate(s.lot.expiry_date)} · {d < 0 ? "expired" : `${d} d`}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><StatusBadge status={s.status} /></td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><StatusBadge status={s.lot?.status} /></td>
                  <td className="px-4 py-1.5 text-right whitespace-nowrap">
                    <StockRowActions
                      inventoryId={s.id}
                      lotId={s.lot?.id ?? ""}
                      lotCode={s.lot?.lot_code ?? ""}
                      warehouseId={warehouse.id}
                      onHand={s.quantity_on_hand}
                      status={s.status}
                      warehouses={warehouses.filter((w) => w.id !== warehouse.id)}
                    />
                  </td>
                </tr>
              ),
            };
          })}
        />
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
          <DateSimpleTable
            caption="Shipments"
            empty="No shipments"
            dateFields={[
              { key: "primary", label: "Dispatched" },
              { key: "secondary", label: "Planned" },
            ]}
            headers={[
              { label: "Shipment" },
              { label: "To" },
              { label: "Dispatched" },
              { label: "Units" },
              { label: "Cold chain" },
              { label: "Status" },
            ]}
            rows={shipments.map((s) => ({
              id: s.id!,
              date: s.dispatched_at ?? s.planned_dispatch_at,
              secondaryDate: s.planned_dispatch_at,
              tr: (
                <tr key={s.id!} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.shipment(s.id!)}><Code>{s.shipment_code}</Code></TL></td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.retailer(s.retailer_id!)}>{s.retailer_name}</TL></td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmtDateTime(s.dispatched_at ?? s.planned_dispatch_at)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmtInt(s.units)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    {s.is_refrigerated ? (s.has_temperature_excursion ? <StatusBadge status="excursion" tone="critical" /> : `${s.min_temp_c}–${s.max_temp_c} °C`) : "—"}
                  </td>
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span className="inline-flex gap-1.5">
                      <StatusBadge status={s.status} />
                      {s.is_late && s.status === "delivered" && <StatusBadge status="late" tone="warning" />}
                    </span>
                  </td>
                </tr>
              ),
            }))}
          />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/warehouses/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

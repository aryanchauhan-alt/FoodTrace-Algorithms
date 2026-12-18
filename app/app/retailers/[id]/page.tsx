import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { DateSimpleTable } from "@/components/data/date-simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { fmtDateTime, fmtInt, fmtPct, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getRetailer } from "@/services/master";

export const metadata: Metadata = { title: "Retailer" };

async function Detail({ params }: { params: PageProps<"/app/retailers/[id]">["params"] }) {
  const { id } = await params;
  const { retailer, shipments } = await getRetailer(id);
  const delivered = shipments.filter((s) => s.status === "delivered");
  const onTime = delivered.filter((s) => !s.is_late).length;
  return (
    <>
      <PageHeader title={retailer.name} description={`${humanize(retailer.retailer_type)} · ${retailer.city}`}
                  crumbs={[{ label: "Retailers", href: "/app/retailers" }, { label: retailer.retailer_code }]}
                  actions={<MasterActions entity="retailer" record={retailer} name={retailer.name} />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Shipments" value={fmtInt(shipments.length)} />
        <MiniStat label="Units received" value={fmtInt(delivered.reduce((a, s) => a + (s.units ?? 0), 0))} />
        <MiniStat label="On-time deliveries" value={delivered.length ? fmtPct((100 * onTime) / delivered.length) : "—"} />
        <MiniStat label="Cold-chain excursions" value={fmtInt(shipments.filter((s) => s.has_temperature_excursion).length)}
                  tone={shipments.some((s) => s.has_temperature_excursion) ? "critical" : undefined} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Contact">
          <KeyValues columns={2} items={[
            { label: "Code", value: <Code>{retailer.retailer_code}</Code> }, { label: "Type", value: humanize(retailer.retailer_type) },
            { label: "Email", value: retailer.contact_email }, { label: "Phone", value: retailer.phone },
            { label: "Address", value: retailer.address },
          ]} />
        </Section>
        <Section title="Shipments received" className="lg:col-span-2" bodyClassName="p-0">
          <DateSimpleTable
            caption="Shipments"
            empty="No shipments"
            dateFields={[
              { key: "primary", label: "Dispatched" },
              { key: "secondary", label: "Delivered" },
            ]}
            headers={[
              { label: "Shipment" },
              { label: "From" },
              { label: "Dispatched" },
              { label: "Units" },
              { label: "Cold chain" },
              { label: "Status" },
            ]}
            rows={shipments.map((s) => ({
              id: s.id!,
              date: s.dispatched_at ?? s.planned_dispatch_at,
              secondaryDate: s.delivered_at,
              tr: (
                <tr key={s.id!} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.shipment(s.id!)}><Code>{s.shipment_code}</Code></TL></td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.warehouse(s.warehouse_id!)}>{s.warehouse_name}</TL></td>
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

export default function Page({ params }: PageProps<"/app/retailers/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

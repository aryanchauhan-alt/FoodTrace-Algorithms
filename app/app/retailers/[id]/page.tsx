import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code } from "@/components/data/status-badge";
import { MasterActions } from "@/features/master/detail-actions";
import { shipmentColumns } from "@/features/shipments/shipment-columns";
import { fmtInt, fmtPct, humanize } from "@/lib/format";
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
          <SimpleTable caption="Shipments" rows={shipments} rowKey={(s) => s.id!} columns={shipmentColumns({ origin: true })} />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/retailers/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

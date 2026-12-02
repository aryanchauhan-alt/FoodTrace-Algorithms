import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2, CircleDashed, PackageCheck, Truck, Warehouse } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { Stagger, StaggerItem } from "@/components/motion/reveal";
import { ShipmentStatusActions } from "@/features/shipments/shipment-forms";
import { TemperatureChart } from "@/features/shipments/temperature-chart";
import { fmtDate, fmtDateTime, fmtInt, fmtNum } from "@/lib/format";
import { href } from "@/lib/links";
import { cn } from "@/lib/utils";
import { getShipment } from "@/services/operations";

export const metadata: Metadata = { title: "Shipment" };

async function Detail({ params }: { params: PageProps<"/app/shipments/[id]">["params"] }) {
  const { id } = await params;
  const { shipment: s, items, readings, recalls } = await getShipment(id);
  const out = readings.filter((r) => s.min_temp_c != null && (Number(r.temperature_c) > Number(s.max_temp_c) || Number(r.temperature_c) < Number(s.min_temp_c)));
  const steps = [
    { icon: Warehouse, label: "Planned", at: s.planned_dispatch_at, done: true, note: `at ${s.warehouse_name}` },
    { icon: Truck, label: s.status === "delayed" ? "Dispatched · delayed" : "Dispatched", at: s.dispatched_at, done: !!s.dispatched_at, note: `${s.carrier} · ${s.vehicle_no}` },
    { icon: CircleDashed, label: "Expected arrival", at: s.expected_arrival_at, done: !!s.delivered_at, note: s.destination_city ?? "" },
    { icon: s.status === "cancelled" ? CircleDashed : PackageCheck, label: s.status === "cancelled" ? "Cancelled" : "Delivered",
      at: s.delivered_at, done: !!s.delivered_at, note: s.is_late && s.delivered_at ? "Arrived late" : s.retailer_name ?? "" },
  ];
  return (
    <>
      <PageHeader title={`Shipment ${s.shipment_code}`} description={`${s.warehouse_name} → ${s.retailer_name}, ${s.destination_city}`}
                  crumbs={[{ label: "Shipments", href: "/app/shipments" }, { label: s.shipment_code ?? "" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin", "warehouse_manager"]}>
                    <ShipmentStatusActions id={id} code={s.shipment_code ?? ""} status={s.status ?? ""} />
                  </IfRole></Suspense>} />
      <Section title="Journey" className="mb-6" actions={<StatusBadge status={s.status} className="text-sm" />}>
        <Stagger className="grid gap-6 sm:grid-cols-4">
          {steps.map((st, i) => (
            <StaggerItem key={st.label} className="relative">
              {i < steps.length - 1 && <span aria-hidden="true" className={cn("absolute top-4 left-9 hidden h-0.5 w-[calc(100%-2.5rem)] sm:block", steps[i + 1].done ? "bg-primary" : "bg-border")} />}
              <span className={cn("relative grid size-8 place-items-center rounded-full border", st.done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground")}>
                {st.done ? <CheckCircle2 className="size-4" aria-hidden="true" /> : <st.icon className="size-4" aria-hidden="true" />}
              </span>
              <p className="mt-3 text-sm font-medium">{st.label}</p>
              <p className="text-xs text-muted-foreground">{st.at ? fmtDateTime(st.at) : "Pending"}</p>
              <p className="text-xs text-muted-foreground">{st.note}</p>
            </StaggerItem>
          ))}
        </Stagger>
      </Section>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Goods on board" className="lg:col-span-2" bodyClassName="p-0">
          <SimpleTable caption="Items" rows={items} rowKey={(i) => i.lot?.id ?? ""}
            columns={[
              { header: "Lot", cell: (i) => <TL href={i.lot ? href.finishedLot(i.lot.id) : null}><Code>{i.lot?.lot_code}</Code></TL> },
              { header: "Product", cell: (i) => <TL href={i.lot?.batch?.product ? href.product(i.lot.batch.product.id) : null}>{i.lot?.batch?.product?.name}</TL> },
              { header: "Units", cell: (i) => fmtInt(i.quantity_units) },
              { header: "Expiry", cell: (i) => fmtDate(i.lot?.expiry_date) },
              { header: "Lot status", cell: (i) => <StatusBadge status={i.lot?.status} /> },
            ]} />
        </Section>
        <Section title="Shipment">
          <KeyValues columns={2} items={[
            { label: "From", value: <TL href={href.warehouse(s.warehouse_id!)}>{s.warehouse_name}</TL> },
            { label: "To", value: <TL href={href.retailer(s.retailer_id!)}>{s.retailer_name}</TL> },
            { label: "Carrier", value: s.carrier }, { label: "Vehicle", value: <Code>{s.vehicle_no}</Code> },
            { label: "Units", value: fmtInt(s.units) }, { label: "Lots", value: fmtInt(s.lots) },
            { label: "Cold chain", value: s.is_refrigerated ? `${fmtNum(s.min_temp_c)}–${fmtNum(s.max_temp_c)} °C` : "Ambient" },
            { label: "Investigations", value: recalls.length ? recalls.map((r) => r.recall_code).join(", ") : "None" },
          ]} />
        </Section>
      </div>
      {s.is_refrigerated && (
        <Section title="Cold-chain telemetry" className="mt-6"
                 description={readings.length ? `${readings.length} readings · ${out.length ? `${out.length} outside ${fmtNum(s.min_temp_c)}–${fmtNum(s.max_temp_c)} °C` : "all within range"}` : "No readings recorded"}
                 actions={out.length ? <StatusBadge status="excursion" tone="critical" /> : readings.length ? <StatusBadge status="within range" tone="good" /> : null}>
          {readings.length ? <TemperatureChart readings={readings} min={Number(s.min_temp_c)} max={Number(s.max_temp_c)} />
                           : <p className="text-sm text-muted-foreground">Telemetry starts at dispatch.</p>}
        </Section>
      )}
    </>
  );
}

export default function Page({ params }: PageProps<"/app/shipments/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

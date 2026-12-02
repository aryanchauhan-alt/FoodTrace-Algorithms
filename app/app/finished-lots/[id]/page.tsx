import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { RecordTestButton, ReleaseLotButton } from "@/features/quality/test-forms";
import { QrCard } from "@/features/passport/qr-card";
import { daysUntil, fmtDate, fmtDateTime, fmtInt, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getFinishedLot, listTestSubjects } from "@/services/operations";

export const metadata: Metadata = { title: "Finished lot" };

async function TestAction({ lotId }: { lotId: string }) {
  const s = await listTestSubjects();
  return <RecordTestButton ingredientLots={s.ingredientLots} finishedLots={s.finishedLots} subject={`finished_lot:${lotId}`} />;
}

async function Detail({ params }: { params: PageProps<"/app/finished-lots/[id]">["params"] }) {
  const { id } = await params;
  const { lot, stock, tests, shipped, recalls } = await getFinishedLot(id);
  const product = lot.batch?.product;
  const days = daysUntil(lot.expiry_date);
  const onHand = stock.reduce((a, s) => a + s.quantity_on_hand, 0);
  const shippedUnits = shipped.reduce((a, s) => a + s.quantity_units, 0);
  return (
    <>
      <PageHeader title={`${product?.name} · ${lot.lot_code}`} description={`Batch ${lot.batch?.batch_code} at ${lot.batch?.factory?.name}`}
                  crumbs={[{ label: "Finished lots", href: "/app/finished-lots" }, { label: lot.lot_code }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin", "quality_inspector"]}>
                    <TestAction lotId={lot.id} />
                    {lot.status === "on_hold" && <ReleaseLotButton lotId={lot.id} lotCode={lot.lot_code} />}
                  </IfRole></Suspense>} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Status" value={<StatusBadge status={lot.status} className="text-sm" />} />
        <MiniStat label="Units packed" value={fmtInt(lot.quantity_units)} />
        <MiniStat label="In warehouses" value={fmtInt(onHand)} />
        <MiniStat label="Shipped" value={fmtInt(shippedUnits)} />
        <MiniStat label="Shelf life left" value={days < 0 ? "Expired" : `${days} d`} tone={days < 0 ? "critical" : days <= 7 ? "warning" : undefined} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Lot record">
          <KeyValues items={[
            { label: "Product", value: <TL href={product ? href.product(product.id) : null}>{product?.name}</TL> },
            { label: "SKU", value: <Code>{product?.sku}</Code> }, { label: "Category", value: humanize(product?.category) },
            { label: "Storage", value: humanize(product?.storage_condition) },
            { label: "Batch", value: <TL href={lot.batch ? href.batch(lot.batch.id) : null}><Code>{lot.batch?.batch_code}</Code></TL> },
            { label: "Supervisor", value: lot.batch?.supervisor_name }, { label: "Packed", value: fmtDate(lot.packaged_on) },
            { label: "Expiry", value: fmtDate(lot.expiry_date) },
            { label: "Trace", value: <TL href={`/app/trace?type=finished_lot&id=${lot.id}`}>Open trace graph →</TL> },
          ]} />
        </Section>
        <div className="grid gap-6 lg:col-span-2">
          <Section title="Where it is" description="Warehouse stock" bodyClassName="p-0">
            <SimpleTable caption="Stock" rows={stock} rowKey={(s) => s.id} empty="No stock left in any warehouse"
              columns={[
                { header: "Warehouse", cell: (s) => <TL href={s.warehouse ? href.warehouse(s.warehouse.id) : null}>{s.warehouse?.name}</TL> },
                { header: "On hand", cell: (s) => fmtInt(s.quantity_on_hand) },
                { header: "Stock status", cell: (s) => <StatusBadge status={s.status} /> },
              ]} />
          </Section>
          <Section title="Where it went" description="Shipments carrying this lot" bodyClassName="p-0">
            <SimpleTable caption="Shipments" rows={shipped} rowKey={(s) => s.shipment?.id ?? ""} empty="Not shipped yet"
              columns={[
                { header: "Shipment", cell: (s) => <TL href={s.shipment ? href.shipment(s.shipment.id) : null}><Code>{s.shipment?.shipment_code}</Code></TL> },
                { header: "Retailer", cell: (s) => <TL href={s.shipment?.retailer ? href.retailer(s.shipment.retailer.id) : null}>{s.shipment?.retailer?.name}</TL> },
                { header: "Units", cell: (s) => fmtInt(s.quantity_units) },
                { header: "Dispatched", cell: (s) => fmtDateTime(s.shipment?.dispatched_at) },
                { header: "Status", cell: (s) => <StatusBadge status={s.shipment?.status} /> },
              ]} />
          </Section>
        </div>
      </div>
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <QrCard token={lot.qr_token} lotCode={lot.lot_code} />
        <Section title="Quality inspections" bodyClassName="p-0">
          <SimpleTable caption="Tests" rows={tests} rowKey={(t) => t.id} empty="No inspections"
            columns={[
              { header: "Test", cell: (t) => <TL href={href.qualityTest(t.id)}><Code>{t.test_code}</Code></TL> },
              { header: "Parameter", cell: (t) => t.parameter },
              { header: "Value", cell: (t) => t.measured_value == null ? "—" : `${fmtNum(t.measured_value)} ${t.unit}` },
              { header: "Tested", cell: (t) => fmtDateTime(t.tested_at) },
              { header: "Result", cell: (t) => <StatusBadge status={t.result} /> },
            ]} />
        </Section>
        <Section title="Recalls" className="lg:col-span-3" bodyClassName="p-0">
          <SimpleTable caption="Recalls" rows={recalls} rowKey={(r) => r.recall?.id ?? ""} empty="Not part of any recall"
            columns={[
              { header: "Recall", cell: (r) => <Code>{r.recall?.recall_code}</Code> },
              { header: "Title", cell: (r) => r.recall?.title, className: "px-4 py-2.5" },
              { header: "Recovered", cell: (r) => `${fmtInt(r.units_recovered)} / ${fmtInt(r.units_at_recall)}` },
              { header: "Status", cell: (r) => <StatusBadge status={r.recall?.status} /> },
            ]} />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/finished-lots/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

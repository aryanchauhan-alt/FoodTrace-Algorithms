import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { ReceiveLotButton } from "@/features/ingredient-lots/lot-forms";
import { RecordTestButton } from "@/features/quality/test-forms";
import { fmtDate, fmtDateTime, fmtMoney, fmtNum, fmtQty, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getIngredientLot, listTestSubjects } from "@/services/operations";

export const metadata: Metadata = { title: "Ingredient lot" };

async function TestAction({ lotId }: { lotId: string }) {
  const s = await listTestSubjects();
  return <RecordTestButton ingredientLots={s.ingredientLots} finishedLots={s.finishedLots} subject={`ingredient_lot:${lotId}`} />;
}

async function Detail({ params }: { params: PageProps<"/app/ingredient-lots/[id]">["params"] }) {
  const { id } = await params;
  const { lot, uses, tests, remaining } = await getIngredientLot(id);
  const unit = lot.ingredient?.unit ?? "";
  const consumed = uses.reduce((a, u) => a + Number(u.quantity_used), 0);
  return (
    <>
      <PageHeader title={`${lot.ingredient?.name} · ${lot.lot_code}`} description={`From ${lot.farm?.name} via ${lot.supplier?.name}, delivered to ${lot.factory?.name}`}
                  crumbs={[{ label: "Ingredient lots", href: "/app/ingredient-lots" }, { label: lot.lot_code }]}
                  actions={<Suspense fallback={null}>
                    {lot.status === "pending" && (
                      <IfRole roles={["super_admin", "manufacturer", "quality_inspector"]}>
                        <ReceiveLotButton lotId={lot.id} ordered={Number(lot.quantity_ordered)} unit={unit} />
                      </IfRole>
                    )}
                    {lot.status !== "pending" && <IfRole roles={["super_admin", "quality_inspector"]}><TestAction lotId={lot.id} /></IfRole>}
                  </Suspense>} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Status" value={<StatusBadge status={lot.status} className="text-sm" />} />
        <MiniStat label="Received" value={fmtQty(lot.quantity_received, unit)} />
        <MiniStat label="Consumed" value={fmtQty(consumed, unit)} />
        <MiniStat label="Remaining" value={fmtQty(remaining, unit)} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Provenance">
          <KeyValues items={[
            { label: "Ingredient", value: lot.ingredient?.name }, { label: "Allergen", value: lot.ingredient?.is_allergen ? lot.ingredient.allergen_note : "None" },
            { label: "Farm", value: <TL href={lot.farm ? href.farm(lot.farm.id) : null}>{lot.farm?.name}</TL> },
            { label: "Farm district", value: `${lot.farm?.district} · ${humanize(lot.farm?.certification)}` },
            { label: "Supplier", value: <TL href={lot.supplier ? href.supplier(lot.supplier.id) : null}>{lot.supplier?.name}</TL> },
            { label: "Factory", value: lot.factory?.name },
            { label: "Harvested", value: fmtDate(lot.harvest_date) }, { label: "Promised", value: fmtDate(lot.promised_date) },
            { label: "Received", value: fmtDate(lot.received_date) }, { label: "Expires", value: fmtDate(lot.expiry_date) },
            { label: "Ordered", value: fmtQty(lot.quantity_ordered, unit) }, { label: "Unit cost", value: fmtMoney(lot.unit_cost) },
          ]} />
        </Section>
        <div className="grid gap-6 lg:col-span-2">
          <Section title="Consumed by production batches" description="Forward traceability, step one" bodyClassName="p-0">
            <SimpleTable caption="Batches" rows={uses} rowKey={(u) => u.batch?.id ?? ""} empty="Not consumed yet"
              columns={[
                { header: "Batch", cell: (u) => <TL href={u.batch ? href.batch(u.batch.id) : null}><Code>{u.batch?.batch_code}</Code></TL> },
                { header: "Product", cell: (u) => <TL href={u.batch?.product ? href.product(u.batch.product.id) : null}>{u.batch?.product?.name}</TL> },
                { header: "Started", cell: (u) => fmtDateTime(u.batch?.started_at) },
                { header: "Used", cell: (u) => fmtQty(u.quantity_used, unit) },
                { header: "Status", cell: (u) => <StatusBadge status={u.batch?.status} /> },
              ]} />
          </Section>
          <Section title="Quality inspections" bodyClassName="p-0">
            <SimpleTable caption="Tests" rows={tests} rowKey={(t) => t.id} empty="No inspections recorded"
              columns={[
                { header: "Test", cell: (t) => <TL href={href.qualityTest(t.id)}><Code>{t.test_code}</Code></TL> },
                { header: "Tested", cell: (t) => fmtDateTime(t.tested_at) },
                { header: "Parameter", cell: (t) => t.parameter },
                { header: "Value", cell: (t) => t.measured_value == null ? "—" : `${fmtNum(t.measured_value)} ${t.unit} (limit ${t.upper_limit ?? t.lower_limit ?? "—"})` },
                { header: "Result", cell: (t) => <StatusBadge status={t.result} /> },
              ]} />
          </Section>
        </div>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/ingredient-lots/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

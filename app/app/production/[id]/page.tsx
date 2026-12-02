import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { PackLotButton } from "@/features/production/pack-form";
import { fmtDate, fmtDateTime, fmtInt, fmtNum, fmtQty } from "@/lib/format";
import { href } from "@/lib/links";
import { getBatch, listWarehouseOptions } from "@/services/operations";

export const metadata: Metadata = { title: "Production batch" };

async function PackAction({ batchId, remaining }: { batchId: string; remaining: number }) {
  const wh = await listWarehouseOptions();
  return <PackLotButton batchId={batchId} warehouses={wh} suggestedUnits={remaining} />;
}

async function Detail({ params }: { params: PageProps<"/app/production/[id]">["params"] }) {
  const { id } = await params;
  const { batch, inputs, lots, recon } = await getBatch(id);
  const remaining = Math.max(0, (batch.planned_units ?? 0) - (batch.produced_units ?? 0));
  const canPack = batch.status === "in_progress" || batch.status === "planned" || batch.status === "completed";
  return (
    <>
      <PageHeader title={`${batch.product_name} · ${batch.batch_code}`} description={`${batch.factory_name}, line ${batch.line_no} · supervised by ${batch.supervisor_name}`}
                  crumbs={[{ label: "Production", href: "/app/production" }, { label: batch.batch_code ?? "" }]}
                  actions={canPack ? <Suspense fallback={null}><IfRole roles={["super_admin", "manufacturer"]}><PackAction batchId={id} remaining={remaining} /></IfRole></Suspense> : null} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Status" value={<StatusBadge status={batch.status} className="text-sm" />} />
        <MiniStat label="Planned" value={fmtInt(batch.planned_units)} />
        <MiniStat label="Produced" value={fmtInt(batch.produced_units)} />
        <MiniStat label="Yield" value={`${fmtNum(batch.yield_pct)}%`} />
        <MiniStat label="Unaccounted units" value={fmtInt(Number(recon?.unaccounted_units ?? 0))}
                  tone={Number(recon?.unaccounted_units ?? 0) !== 0 ? "warning" : "good"} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Batch reconciliation" description="batch_reconciliation(): where every produced unit is now">
          <KeyValues items={[
            { label: "Started", value: fmtDateTime(batch.started_at) }, { label: "Completed", value: fmtDateTime(batch.completed_at) },
            { label: "Produced", value: fmtInt(Number(recon?.produced_units ?? 0)) }, { label: "Shipped", value: fmtInt(Number(recon?.shipped_units ?? 0)) },
            { label: "On hand", value: fmtInt(Number(recon?.on_hand_units ?? 0)) }, { label: "Written off", value: fmtInt(Number(recon?.written_off_units ?? 0)) },
          ]} />
          <p className="mt-4 text-xs text-muted-foreground">Produced − shipped − on hand − written off = {fmtInt(Number(recon?.unaccounted_units ?? 0))}. Zero means every unit is accounted for.</p>
        </Section>
        <Section title="Ingredient inputs" description="Backward traceability: each input lot, its supplier and farm" className="lg:col-span-2" bodyClassName="p-0">
          <SimpleTable caption="Inputs" rows={inputs} rowKey={(i) => i.lot?.id ?? ""}
            columns={[
              { header: "Ingredient", cell: (i) => i.lot?.ingredient?.name },
              { header: "Lot", cell: (i) => <TL href={i.lot ? href.ingredientLot(i.lot.id) : null}><Code>{i.lot?.lot_code}</Code></TL> },
              { header: "Supplier", cell: (i) => <TL href={i.lot?.supplier ? href.supplier(i.lot.supplier.id) : null}>{i.lot?.supplier?.name}</TL> },
              { header: "Farm", cell: (i) => <TL href={i.lot?.farm ? href.farm(i.lot.farm.id) : null}>{i.lot?.farm?.name}</TL> },
              { header: "Used", cell: (i) => fmtQty(i.quantity_used, i.lot?.ingredient?.unit) },
              { header: "Lot status", cell: (i) => <StatusBadge status={i.lot?.status} /> },
            ]} />
        </Section>
      </div>
      <Section title="Finished lots" description="Packed output and where it is stored" className="mt-6" bodyClassName="p-0">
        <SimpleTable caption="Finished lots" rows={lots} rowKey={(l) => l.id} empty="Nothing packed yet"
          columns={[
            { header: "Lot", cell: (l) => <TL href={href.finishedLot(l.id)}><Code>{l.lot_code}</Code></TL> },
            { header: "Units", cell: (l) => fmtInt(l.quantity_units) },
            { header: "Packed", cell: (l) => fmtDate(l.packaged_on) },
            { header: "Expiry", cell: (l) => fmtDate(l.expiry_date) },
            { header: "Stored at", cell: (l) => l.inventory.map((i, k) => <span key={k}>{k > 0 && ", "}<TL href={i.warehouse ? href.warehouse(i.warehouse.id) : null}>{i.warehouse?.name}</TL> ({fmtInt(i.quantity_on_hand)})</span>) },
            { header: "Status", cell: (l) => <StatusBadge status={l.status} /> },
          ]} />
      </Section>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/production/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

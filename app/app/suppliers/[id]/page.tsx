import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { ScorePill } from "@/features/master/tables";
import { fmtDate, fmtInt, fmtNum, fmtPct, fmtQty } from "@/lib/format";
import { href } from "@/lib/links";
import { getSupplier } from "@/services/master";
import { differenceInCalendarDays, parseISO } from "date-fns";

export const metadata: Metadata = { title: "Supplier" };

async function Detail({ params }: { params: PageProps<"/app/suppliers/[id]">["params"] }) {
  const { id } = await params;
  const { supplier, score, lots } = await getSupplier(id);
  const penalties = score ? [
    { label: "Quality", weight: 35, basis: `${fmtInt(score.failed_tests)} of ${fmtInt(score.tests)} tests failed`, penalty: Number(score.quality_penalty) },
    { label: "Acceptance", weight: 25, basis: `${fmtInt(score.rejected_lots)} of ${fmtInt(score.lots)} lots rejected`, penalty: Number(score.rejection_penalty) },
    { label: "Punctuality", weight: 20, basis: `${fmtInt(score.late_deliveries)} of ${fmtInt(score.delivered_lots)} deliveries late`, penalty: Number(score.delay_penalty) },
    { label: "Quantity accuracy", weight: 10, basis: `${fmtPct(score.qty_discrepancy_pct)} total ordered-vs-received gap`, penalty: Number(score.discrepancy_penalty) },
    { label: "Incident history", weight: 10, basis: `${fmtInt(score.incidents)} recall(s) originating from its lots (3+ = full weight)`, penalty: Number(score.incident_penalty) },
  ] : [];
  return (
    <>
      <PageHeader title={supplier.name} description={`${supplier.city} · contact ${supplier.contact_person}`}
                  crumbs={[{ label: "Suppliers", href: "/app/suppliers" }, { label: supplier.supplier_code }]}
                  actions={<MasterActions entity="supplier" record={supplier} name={supplier.name} />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Reliability score" description="100 minus weighted penalties — computed in SQL by supplier_scorecard()">
          {score ? (
            <div className="grid gap-5">
              <div className="flex items-end gap-3">
                <p className="font-heading text-5xl tabular-nums">{fmtNum(score.score)}</p>
                <div className="pb-2"><ScorePill score={Number(score.score)} /></div>
              </div>
              <ul className="grid gap-3">
                {penalties.map((p) => (
                  <li key={p.label} className="grid gap-1">
                    <div className="flex justify-between text-sm"><span>{p.label} <span className="text-xs text-muted-foreground">(max −{p.weight})</span></span>
                      <span className="tabular-nums text-muted-foreground">−{fmtNum(p.penalty)}</span></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className="h-full rounded-full bg-critical/70" style={{ width: `${(100 * p.penalty) / p.weight}%` }} />
                    </div>
                    <p className="text-xs text-muted-foreground">{p.basis}</p>
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="text-sm text-muted-foreground">No scorecard visible for your role.</p>}
        </Section>
        <div className="grid gap-6 lg:col-span-2">
          <Section title="Company">
            <KeyValues columns={3} items={[
              { label: "Code", value: <Code>{supplier.supplier_code}</Code> }, { label: "GSTIN", value: <Code>{supplier.gstin}</Code> },
              { label: "Status", value: <StatusBadge status={supplier.status} /> }, { label: "Email", value: supplier.email },
              { label: "Phone", value: supplier.phone }, { label: "Onboarded", value: fmtDate(supplier.onboarded_on) },
            ]} />
          </Section>
          <div className="grid gap-3 sm:grid-cols-3">
            <MiniStat label="Lots supplied" value={fmtInt(lots.length)} />
            <MiniStat label="Late deliveries" value={fmtInt(score?.late_deliveries)} tone={(score?.late_deliveries ?? 0) > 3 ? "warning" : undefined} />
            <MiniStat label="Rejected lots" value={fmtInt(score?.rejected_lots)} tone={(score?.rejected_lots ?? 0) > 0 ? "critical" : undefined} />
          </div>
        </div>
      </div>
      <Section title="Ingredient lots" description="Delivery and acceptance history" className="mt-6" bodyClassName="p-0">
        <SimpleTable caption="Ingredient lots" rows={lots} rowKey={(l) => l.id}
          columns={[
            { header: "Lot", cell: (l) => <TL href={href.ingredientLot(l.id)}><Code>{l.lot_code}</Code></TL> },
            { header: "Ingredient", cell: (l) => l.ingredient?.name },
            { header: "Farm", cell: (l) => l.farm ? <TL href={href.farm(l.farm.id)}>{l.farm.name}</TL> : "—" },
            { header: "Delivered to", cell: (l) => l.factory?.name },
            { header: "Promised", cell: (l) => fmtDate(l.promised_date) },
            { header: "Received", cell: (l) => {
              if (!l.received_date) return <span className="text-muted-foreground">Awaiting</span>;
              const late = differenceInCalendarDays(parseISO(l.received_date), parseISO(l.promised_date));
              return <span>{fmtDate(l.received_date)}{late > 0 && <span className="ml-1.5 text-xs text-warning-foreground dark:text-warning">+{late} d late</span>}</span>;
            } },
            { header: "Ordered → received", cell: (l) => `${fmtQty(l.quantity_ordered)} → ${fmtQty(l.quantity_received, l.ingredient?.unit)}` },
            { header: "Status", cell: (l) => <StatusBadge status={l.status} /> },
          ]} />
      </Section>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/suppliers/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

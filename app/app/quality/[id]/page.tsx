import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, Section } from "@/components/data/section";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { fmtDateTime, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getQualityTest } from "@/services/operations";

export const metadata: Metadata = { title: "Quality inspection" };

async function Detail({ params }: { params: PageProps<"/app/quality/[id]">["params"] }) {
  const { id } = await params;
  const { test, recalls } = await getQualityTest(id);
  const il = test.ingredient_lot, fl = test.finished_lot;
  const lo = test.lower_limit, hi = test.upper_limit, v = test.measured_value;
  const pct = v != null && hi != null ? Math.min(100, (100 * Number(v)) / (Number(hi) * 1.6)) : null;
  return (
    <>
      <PageHeader title={`${test.parameter} · ${test.test_code}`} description={`${humanize(test.test_type)} test by ${test.lab_name}`}
                  crumbs={[{ label: "Quality assurance", href: "/app/quality" }, { label: test.test_code }]}
                  actions={<StatusBadge status={test.result} className="text-sm" />} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Result" className="lg:col-span-2">
          <div className="flex flex-wrap items-end gap-6">
            <p className="font-heading text-5xl tabular-nums">{v == null ? "—" : fmtNum(v)} <span className="text-xl text-muted-foreground">{test.unit}</span></p>
            <p className="pb-2 text-sm text-muted-foreground">
              Limit {lo != null && hi != null ? `${fmtNum(lo)}–${fmtNum(hi)}` : hi != null ? `≤ ${fmtNum(hi)}` : lo != null ? `≥ ${fmtNum(lo)}` : "not set"} {test.unit}
            </p>
          </div>
          {pct != null && hi != null && (
            <div className="mt-6" role="img" aria-label={`Measured ${v} against an upper limit of ${hi}`}>
              <div className="relative h-2.5 rounded-full bg-muted">
                <div className={`absolute inset-y-0 left-0 rounded-full ${test.result === "fail" ? "bg-critical" : "bg-success"}`} style={{ width: `${pct}%` }} />
                <div className="absolute -top-1.5 h-5.5 w-0.5 bg-foreground" style={{ left: `${100 / 1.6}%` }} />
              </div>
              <p className="mt-2 text-xs text-muted-foreground" style={{ paddingLeft: `calc(${100 / 1.6}% - 1.5rem)` }}>limit {fmtNum(hi)}</p>
            </div>
          )}
          {test.notes && <p className="mt-6 rounded-lg bg-muted/60 p-4 text-sm">{test.notes}</p>}
        </Section>
        <Section title="Record">
          <KeyValues columns={2} items={[
            { label: "Tested at", value: fmtDateTime(test.tested_at) }, { label: "Inspector", value: test.inspector_name },
            { label: "Laboratory", value: test.lab_name }, { label: "Entered by", value: test.recorder?.full_name ?? "Seeded record" },
            { label: il ? "Ingredient lot" : "Finished lot", value: il
              ? <TL href={href.ingredientLot(il.id)}><Code>{il.lot_code}</Code></TL>
              : <TL href={fl ? href.finishedLot(fl.id) : null}><Code>{fl?.lot_code}</Code></TL> },
            { label: "Material", value: il?.ingredient?.name ?? fl?.batch?.product?.name },
            { label: "Lot status now", value: <StatusBadge status={il?.status ?? fl?.status} /> },
            { label: il ? "Supplier" : "Batch", value: il ? <TL href={il.supplier ? href.supplier(il.supplier.id) : null}>{il.supplier?.name}</TL>
                                                          : <TL href={fl?.batch ? href.batch(fl.batch.id) : null}><Code>{fl?.batch?.batch_code}</Code></TL> },
          ]} />
          {recalls.length > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">Linked investigations</p>
              <ul className="mt-2 grid gap-1">{recalls.map((r) => <li key={r.id} className="text-sm"><Code>{r.recall_code}</Code> {r.title} <StatusBadge status={r.status} /></li>)}</ul>
            </div>
          )}
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/quality/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

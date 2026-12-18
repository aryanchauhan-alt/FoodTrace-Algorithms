import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { RankBars, TimeBars } from "@/components/charts/bar-charts";
import { STATUS } from "@/lib/chart-colors";
import { RateLine } from "@/components/charts/line-chart";
import { MiniStat, Section, SkeletonBlock, TableSkeleton } from "@/components/data/section";
import { QualityTable } from "@/features/operations/tables";
import { RangeFilter } from "@/features/overview/range-filter";
import { RecordTestButton } from "@/features/quality/test-forms";
import { formatDateRangeLabel, parseDateRangeParams } from "@/lib/date-filter";
import { fmtInt, fmtPct, humanize, isoDay } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { getQualityByType, listQualityTests, listTestSubjects } from "@/services/operations";

export const metadata: Metadata = { title: "Quality assurance" };

async function Analytics({ searchParams }: { searchParams: PageProps<"/app/quality">["searchParams"] }) {
  const { range, from: qFrom, to: qTo } = await searchParams;
  const filter = parseDateRangeParams({ range, from: qFrom, to: qTo }, "180d");
  const from = filter.from || "2020-01-01";
  const to = filter.to || isoDay(new Date());

  const sb = await createClient();
  const [{ data: trend }, byType] = await Promise.all([
    sb.rpc("dashboard_quality_trend", { p_from: from, p_to: to }),
    getQualityByType(filter.from || undefined, filter.to || undefined),
  ]);
  const rows = (trend ?? []).map((t) => ({
    period: t.period, passed: Number(t.tests) - Number(t.failures), ingredient: Number(t.ingredient_failures), finished: Number(t.finished_failures),
    rate: Number(t.tests) ? Math.round((1000 * Number(t.failures)) / Number(t.tests)) / 10 : 0,
  }));
  const tests = rows.reduce((a, r) => a + r.passed + r.ingredient + r.finished, 0);
  const fails = rows.reduce((a, r) => a + r.ingredient + r.finished, 0);
  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label={`Completed (${formatDateRangeLabel(filter)})`} value={fmtInt(tests)} />
        <MiniStat label="Failures" value={fmtInt(fails)} tone={fails ? "critical" : "good"} />
        <MiniStat label="Failure rate" value={tests ? fmtPct((100 * fails) / tests) : "—"} />
        <MiniStat label="Ingredient vs finished failures" value={`${fmtInt(rows.reduce((a, r) => a + r.ingredient, 0))} / ${fmtInt(rows.reduce((a, r) => a + r.finished, 0))}`} />
      </div>
      <div className="mb-6 grid gap-6 xl:grid-cols-3">
        <Section title="Outcomes per week" description="Completed inspections by result" className="xl:col-span-2">
          <TimeBars data={rows.map((r) => ({ period: r.period, passed: r.passed, failed: r.ingredient + r.finished }))} ariaLabel="Weekly passes and failures"
                    series={[{ key: "passed", label: "Passed", color: STATUS.good }, { key: "failed", label: "Failed", color: STATUS.critical }]} />
        </Section>
        <Section title="Failure rate by test type" description="Share of completed tests that failed">
          <RankBars data={byType.map((t) => ({ label: humanize(t.type), value: Math.round(t.rate * 10) / 10 }))} valueSuffix="%" color="var(--critical)"
                    ariaLabel="Failure rate by test type" />
        </Section>
      </div>
      <Section title="Weekly failure rate" className="mb-6">
        <RateLine data={rows} dataKey="rate" label="Failure rate" ariaLabel="Weekly failure rate (%)" color="var(--critical)" />
      </Section>
    </>
  );
}

async function Rows() {
  return <QualityTable rows={await listQualityTests()} />;
}

async function RecordAction() {
  const s = await listTestSubjects();
  return <RecordTestButton ingredientLots={s.ingredientLots} finishedLots={s.finishedLots} />;
}

export default function Page({ searchParams }: PageProps<"/app/quality">) {
  return (
    <>
      <PageHeader title="Quality assurance" description="Laboratory and line inspections. A failed result puts the tested lot on hold automatically."
                  crumbs={[{ label: "Quality assurance" }]}
                  actions={
                    <div className="flex flex-wrap items-center gap-2">
                      <Suspense fallback={null}><RangeFilter defaultPreset="180d" /></Suspense>
                      <Suspense fallback={null}><IfRole roles={["super_admin", "quality_inspector"]}><RecordAction /></IfRole></Suspense>
                    </div>
                  } />
      <Suspense fallback={<SkeletonBlock className="mb-6 h-96" />}><Analytics searchParams={searchParams} /></Suspense>
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

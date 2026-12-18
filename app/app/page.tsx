import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { NoticeToast } from "@/components/app-shell/notice-toast";
import { Dashboard, DashboardSkeleton } from "@/features/overview/dashboard";
import { Greeting } from "@/features/overview/greeting";
import { OverviewMetrics, OverviewMetricsSkeleton } from "@/features/overview/metrics";
import { RangeFilter } from "@/features/overview/range-filter";
import { parseDateRangeParams } from "@/lib/date-filter";

export const metadata: Metadata = { title: "Overview" };

async function DashboardForRange({ searchParams }: { searchParams: PageProps<"/app">["searchParams"] }) {
  const { range, from, to } = await searchParams;
  return <Dashboard filter={parseDateRangeParams({ range, from, to }, "90d")} />;
}

export default function OverviewPage({ searchParams }: PageProps<"/app">) {
  return (
    <>
      <PageHeader title="Command centre" description="Live state of the supply chain, read directly from the FoodTrace database."
                  crumbs={[{ label: "Overview" }]}
                  actions={<Suspense fallback={<div className="h-8 w-72 rounded-lg bg-muted" />}><RangeFilter /></Suspense>} />
      <Suspense fallback={<div className="mb-6 h-5 w-80 rounded bg-muted" />}>
        <div className="mb-6"><Greeting /></div>
      </Suspense>
      <Suspense fallback={<OverviewMetricsSkeleton />}>
        <OverviewMetrics />
      </Suspense>
      <div className="mt-6">
        <Suspense fallback={<DashboardSkeleton />}>
          <DashboardForRange searchParams={searchParams} />
        </Suspense>
      </div>
      <Suspense fallback={null}><NoticeToast /></Suspense>
    </>
  );
}

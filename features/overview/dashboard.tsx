import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { RankBars, TimeBars } from "@/components/charts/bar-charts";
import { STATUS } from "@/lib/chart-colors";
import { ErrorState } from "@/components/data/error-state";
import { Section } from "@/components/data/section";
import { EmptyState } from "@/components/data/empty-state";
import { Reveal } from "@/components/motion/reveal";
import {
  ActivityPanel,
  AlertsPanel,
  RecallHistoryPanel,
  type AlertFeedItem,
} from "@/features/overview/dashboard-panels";
import { type DateRangeValue } from "@/lib/date-filter";
import { fmtAgo, fmtInt, fmtPct, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getDashboard } from "@/services/dashboard";

export async function Dashboard({ filter }: { filter: DateRangeValue }) {
  const d = await getDashboard(filter);
  if (d.error) return <ErrorState detail={d.error} />;

  const totalUnits = d.productionWeekly.reduce((a, r) => a + r.units, 0);
  const tests = d.quality.reduce((a, r) => a + r.passed + r.failed, 0);
  const fails = d.quality.reduce((a, r) => a + r.failed, 0);
  const delivered = d.shipments.reduce((a, r) => a + r.onTime + r.late, 0);
  const onTime = d.shipments.reduce((a, r) => a + r.onTime, 0);

  const alertItems: AlertFeedItem[] = [
    ...d.recalls
      .filter((r) => r.status === "investigating" || r.status === "active")
      .map((r) => ({
        id: `recall-${r.id}`,
        kind: "recall" as const,
        tone: "critical" as const,
        title: `${r.recall_code} · ${humanize(r.status)}`,
        detail: r.title ?? "",
        date: r.opened_at,
        link: href.recall(r.id!),
      })),
    ...d.excursions.map((e) => ({
      id: `exc-${e.shipment_id}`,
      kind: "excursion" as const,
      tone: "critical" as const,
      title: `Cold-chain breach on ${e.shipment_code}`,
      detail: `Peak ${e.peak_temp_c} °C (limit ${e.max_temp_c} °C), ${e.breach_readings} readings`,
      date: e.last_breach_at ?? e.first_breach_at,
      link: href.shipment(e.shipment_id!),
    })),
    ...d.failed.map((f) => ({
      id: `qa-${f.id}`,
      kind: "quality" as const,
      tone: "critical" as const,
      title: `${f.test_code} failed`,
      detail: `${f.parameter} on ${f.subject_code} (${f.subject_name})`,
      date: f.tested_at,
      link: href.qualityTest(f.id!),
    })),
    ...d.delayed.map((s) => ({
      id: `del-${s.id}`,
      kind: "delayed" as const,
      tone: "warning" as const,
      title: `${s.shipment_code} delayed`,
      detail: `Due ${fmtAgo(s.expected_arrival_at)} · ${s.retailer_name}`,
      date: s.expected_arrival_at,
      link: href.shipment(s.id!),
    })),
    ...d.expiring
      .filter((e) => e.urgency !== "warning")
      .map((e) => ({
        id: `exp-${e.inventory_id}`,
        kind: "expiring" as const,
        tone: e.urgency === "expired" ? ("critical" as const) : ("warning" as const),
        title: `${e.lot_code} ${e.urgency === "expired" ? "expired" : e.days_left === 0 ? "expires today" : `expires in ${e.days_left} d`}`,
        detail: `${fmtInt(e.quantity_on_hand)} × ${e.product_name} at ${e.warehouse_name}`,
        date: e.expiry_date,
        link: href.finishedLot(e.finished_lot_id!),
      })),
    ...d.lowStock.map((l) => ({
      id: `low-${l.product_id}`,
      kind: "low_stock" as const,
      tone: "warning" as const,
      title: `Low stock: ${l.name}`,
      detail: `${fmtInt(l.saleable_units)} saleable, minimum ${fmtInt(l.min_stock_units)}`,
      date: null,
      link: href.product(l.product_id!),
    })),
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-6 xl:grid-cols-3">
        <Reveal className="min-w-0 xl:col-span-2">
          <Section title="Production output" description={`${fmtInt(totalUnits)} units from ${fmtInt(d.batches)} batches · finished units per week`}>
            {d.productionWeekly.length ? (
              <TimeBars data={d.productionWeekly} series={[{ key: "units", label: "Units produced", color: "var(--chart-1)" }]}
                        ariaLabel="Finished units produced per week" />
            ) : <EmptyState title="No production in this range" description="Your role may not include production data." />}
          </Section>
        </Reveal>
        <Reveal delay={0.05} className="min-w-0">
          <Section title="Output by category" description="Units in the selected range">
            {d.productionByCategory.length ? (
              <RankBars data={d.productionByCategory.map((c) => ({ ...c, label: humanize(c.label) }))} ariaLabel="Units by product category" />
            ) : <EmptyState title="No data" />}
          </Section>
        </Reveal>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Quality inspections"
                 description={tests ? `${fmtInt(tests)} completed · ${fmtPct((100 * fails) / tests)} failure rate` : "Completed tests per week"}
                 actions={<Link href="/app/quality" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Open QA <ArrowUpRight className="size-3" /></Link>}>
          {d.quality.length ? (
            <TimeBars data={d.quality} ariaLabel="Passed and failed quality tests per week"
                      series={[{ key: "passed", label: "Passed", color: STATUS.good }, { key: "failed", label: "Failed", color: STATUS.critical }]} />
          ) : <EmptyState title="No inspections in this range" />}
        </Section>
        <Section title="Delivery performance"
                 description={delivered ? `${fmtPct((100 * onTime) / delivered)} on time across ${fmtInt(delivered)} deliveries` : "Shipments per dispatch week"}
                 actions={<Link href="/app/shipments" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Open shipments <ArrowUpRight className="size-3" /></Link>}>
          {d.shipments.length ? (
            <TimeBars data={d.shipments} ariaLabel="On-time, late and in-flight shipments per week"
                      series={[{ key: "onTime", label: "On time", color: STATUS.good }, { key: "late", label: "Late", color: STATUS.warning },
                               { key: "inFlight", label: "In flight", color: STATUS.neutral }]} />
          ) : <EmptyState title="No shipments in this range" description="Your role may not include shipment data." />}
        </Section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <AlertsPanel items={alertItems} />
        <Section title="Warehouse utilisation" description="Units on hand vs capacity, by stock status">
          {d.warehouses.length ? (
            <ul className="grid gap-4">
              {d.warehouses.map((w) => {
                const cap = w.capacity_units ?? 1;
                const seg = (n: number | null) => `${Math.min(100, (100 * (n ?? 0)) / cap)}%`;
                return (
                  <li key={w.warehouse_id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                      <Link href={href.warehouse(w.warehouse_id!)} className="truncate font-medium hover:text-primary">{w.name}</Link>
                      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{fmtInt(w.units_on_hand)} / {fmtInt(cap)}</span>
                    </div>
                    <div className="flex h-2 gap-[2px] overflow-hidden rounded-full bg-muted" role="img"
                         aria-label={`${w.name}: ${fmtInt(w.units_available)} available, ${fmtInt(w.units_on_hold)} on hold, ${fmtInt(w.units_quarantined)} quarantined`}>
                      <span style={{ width: seg(w.units_available) }} className="bg-[var(--chart-1)] transition-[width] duration-700" />
                      <span style={{ width: seg(w.units_on_hold) }} className="bg-warning" />
                      <span style={{ width: seg(w.units_quarantined) }} className="bg-critical" />
                    </div>
                  </li>
                );
              })}
              <li className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[var(--chart-1)]" />Available</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-warning" />On hold</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-critical" />Quarantined</span>
              </li>
            </ul>
          ) : <EmptyState title="No warehouse stock visible" />}
        </Section>
        <Section title="Supplier reliability" description="Score 0–100 from tests, rejections, delays, discrepancies, incidents"
                 actions={<Link href="/app/suppliers" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">Details <ArrowUpRight className="size-3" /></Link>}>
          {d.suppliers.length ? (
            <RankBars data={d.suppliers.filter((s) => (s.lots ?? 0) > 0).map((s) => ({ label: s.supplier_name ?? "", value: Number(s.score) }))}
                      ariaLabel="Supplier reliability scores" />
          ) : <EmptyState title="No supplier data visible" />}
        </Section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ActivityPanel items={d.activity} />
        <RecallHistoryPanel items={d.recalls} />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="grid gap-6" aria-hidden="true">
      <div className="grid gap-6 xl:grid-cols-3">
        <div className="h-80 animate-pulse rounded-xl border border-border bg-card xl:col-span-2" />
        <div className="h-80 animate-pulse rounded-xl border border-border bg-card" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-72 animate-pulse rounded-xl border border-border bg-card" />
        <div className="h-72 animate-pulse rounded-xl border border-border bg-card" />
      </div>
    </div>
  );
}


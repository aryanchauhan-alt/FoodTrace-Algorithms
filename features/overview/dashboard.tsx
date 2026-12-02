import Link from "next/link";
import {
  ArrowUpRight, Boxes, ClipboardCheck, PackageCheck, ShieldAlert, Thermometer, Timer, Truck,
} from "lucide-react";
import { RankBars, TimeBars } from "@/components/charts/bar-charts";
import { STATUS } from "@/lib/chart-colors";
import { ErrorState } from "@/components/data/error-state";
import { Section } from "@/components/data/section";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { EmptyState } from "@/components/data/empty-state";
import { Reveal } from "@/components/motion/reveal";
import { fmtAgo, fmtDate, fmtInt, fmtPct, humanize } from "@/lib/format";
import { href, hrefForRef } from "@/lib/links";
import { getDashboard, type RangeKey } from "@/services/dashboard";
import { cn } from "@/lib/utils";

export async function Dashboard({ range }: { range: RangeKey }) {
  const d = await getDashboard(range);
  if (d.error) return <ErrorState detail={d.error} />;

  const totalUnits = d.productionWeekly.reduce((a, r) => a + r.units, 0);
  const tests = d.quality.reduce((a, r) => a + r.passed + r.failed, 0);
  const fails = d.quality.reduce((a, r) => a + r.failed, 0);
  const delivered = d.shipments.reduce((a, r) => a + r.onTime + r.late, 0);
  const onTime = d.shipments.reduce((a, r) => a + r.onTime, 0);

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
        <Alerts d={d} />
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
        <Section title="Recent activity" description="Latest events across the records you can access" bodyClassName="p-0">
          <ActivityFeed items={d.activity} />
        </Section>
        <Section title="Recall history" description="Investigations and recalls, newest first" bodyClassName="p-0">
          {d.recalls.length ? (
            <ul className="divide-y divide-border">
              {d.recalls.map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm"><Code>{r.recall_code}</Code><StatusBadge status={r.severity} /></p>
                    <p className="mt-1 truncate text-sm text-muted-foreground">{r.title}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <StatusBadge status={r.status} />
                    <p className="mt-1 text-xs text-muted-foreground">
                      {r.units_affected ? `${fmtInt(r.units_recovered)} / ${fmtInt(r.units_affected)} recovered` : fmtDate(r.opened_at)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No recalls on record" />}
        </Section>
      </div>
    </div>
  );
}

function Alerts({ d }: { d: Awaited<ReturnType<typeof getDashboard>> }) {
  type Item = { icon: React.ElementType; tone: "critical" | "warning"; title: string; detail: string; link?: string | null };
  const items: Item[] = [
    ...d.recalls.filter((r) => r.status === "investigating" || r.status === "active").map((r) => ({
      icon: ShieldAlert, tone: "critical" as const, title: `${r.recall_code} · ${humanize(r.status)}`, detail: r.title ?? "", link: href.recall(r.id!) })),
    ...d.excursions.map((e) => ({
      icon: Thermometer, tone: "critical" as const, title: `Cold-chain breach on ${e.shipment_code}`,
      detail: `Peak ${e.peak_temp_c} °C (limit ${e.max_temp_c} °C), ${e.breach_readings} readings`, link: href.shipment(e.shipment_id!) })),
    ...d.failed.map((f) => ({
      icon: ClipboardCheck, tone: "critical" as const, title: `${f.test_code} failed`,
      detail: `${f.parameter} on ${f.subject_code} (${f.subject_name})`, link: href.qualityTest(f.id!) })),
    ...d.delayed.map((s) => ({
      icon: Truck, tone: "warning" as const, title: `${s.shipment_code} delayed`, detail: `Due ${fmtAgo(s.expected_arrival_at)} · ${s.retailer_name}`, link: href.shipment(s.id!) })),
    ...d.expiring.filter((e) => e.urgency !== "warning").map((e) => ({
      icon: Timer, tone: e.urgency === "expired" ? ("critical" as const) : ("warning" as const),
      title: `${e.lot_code} ${e.urgency === "expired" ? "expired" : e.days_left === 0 ? "expires today" : `expires in ${e.days_left} d`}`,
      detail: `${fmtInt(e.quantity_on_hand)} × ${e.product_name} at ${e.warehouse_name}`, link: href.finishedLot(e.finished_lot_id!) })),
    ...d.lowStock.map((l) => ({
      icon: Boxes, tone: "warning" as const, title: `Low stock: ${l.name}`, detail: `${fmtInt(l.saleable_units)} saleable, minimum ${fmtInt(l.min_stock_units)}`, link: href.product(l.product_id!) })),
  ];
  return (
    <Section title="Alerts" description={items.length ? `${items.length} items need attention` : "Everything within limits"} bodyClassName="p-0">
      {items.length ? (
        <ul className="max-h-[22rem] divide-y divide-border overflow-y-auto">
          {items.map((a, i) => {
            const body = (
              <div className="flex items-start gap-3 px-5 py-3">
                <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
                  a.tone === "critical" ? "bg-critical/10 text-critical" : "bg-warning/15 text-warning-foreground dark:text-warning")}>
                  <a.icon className="size-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                </div>
              </div>
            );
            return <li key={i}>{a.link ? <Link href={a.link} className="block transition-colors hover:bg-muted/50">{body}</Link> : body}</li>;
          })}
        </ul>
      ) : (
        <div className="flex items-center gap-3 px-5 py-6 text-sm text-muted-foreground">
          <PackageCheck className="size-4 text-success" aria-hidden="true" /> No open alerts.
        </div>
      )}
    </Section>
  );
}

const KIND_STYLE: Record<string, string> = {
  production: "bg-[var(--chart-1)]", quality: "bg-success", quality_fail: "bg-critical", shipment: "bg-[var(--chart-2)]",
  delivery: "bg-[var(--chart-2)]", recall: "bg-critical", receipt: "bg-[var(--chart-3)]",
};

function ActivityFeed({ items }: { items: { at: string; kind: string; title: string; detail: string; ref_type: string; ref_id: string }[] }) {
  if (!items.length) return <EmptyState title="No recent activity" />;
  return (
    <ol className="divide-y divide-border">
      {items.map((a, i) => {
        const link = hrefForRef(a.ref_type, a.ref_id);
        const body = (
          <div className="flex items-start gap-3 px-5 py-3">
            <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND_STYLE[a.kind] ?? "bg-muted-foreground")} aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="text-sm">{a.title}</p>
              <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
            </div>
            <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.at}>{fmtAgo(a.at)}</time>
          </div>
        );
        return <li key={i}>{link ? <Link href={link} className="block hover:bg-muted/50">{body}</Link> : body}</li>;
      })}
    </ol>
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


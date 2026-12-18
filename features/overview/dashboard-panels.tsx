"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Boxes,
  ClipboardCheck,
  PackageCheck,
  ShieldAlert,
  Thermometer,
  Timer,
  Truck,
} from "lucide-react";
import { DateFilterBar } from "@/components/data/date-filter";
import { EmptyState } from "@/components/data/empty-state";
import { Section } from "@/components/data/section";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { EMPTY_DATE_RANGE, isInDateRange, type DatePresetKey, type DateRangeValue } from "@/lib/date-filter";
import { fmtAgo, fmtDate, fmtInt, humanize } from "@/lib/format";
import { hrefForRef } from "@/lib/links";
import { cn } from "@/lib/utils";

const PANEL_PRESETS: Exclude<DatePresetKey, "custom">[] = ["all", "today", "7d", "30d"];

export type AlertFeedItem = {
  id: string;
  kind: "recall" | "excursion" | "quality" | "delayed" | "expiring" | "low_stock";
  tone: "critical" | "warning";
  title: string;
  detail: string;
  date: string | null;
  link?: string | null;
};

const ALERT_ICONS: Record<AlertFeedItem["kind"], React.ElementType> = {
  recall: ShieldAlert,
  excursion: Thermometer,
  quality: ClipboardCheck,
  delayed: Truck,
  expiring: Timer,
  low_stock: Boxes,
};

export function AlertsPanel({ items }: { items: AlertFeedItem[] }) {
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [kindFilter, setKindFilter] = useState<string>("");

  const filtered = useMemo(
    () =>
      items.filter(
        (a) =>
          (!kindFilter || a.kind === kindFilter) &&
          isInDateRange(a.date, dateRange),
      ),
    [items, kindFilter, dateRange],
  );

  return (
    <Section
      title="Alerts"
      description={filtered.length ? `${filtered.length} of ${items.length} items need attention` : "Everything within filter"}
      bodyClassName="p-0"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
        <DateFilterBar
          value={dateRange}
          onChange={setDateRange}
          quickPresets={PANEL_PRESETS}
          compact
        />
        <select
          aria-label="Filter alert type"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          className="h-8 rounded-lg border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">All types</option>
          <option value="recall">Recalls</option>
          <option value="excursion">Cold chain</option>
          <option value="quality">Failed QA</option>
          <option value="delayed">Delayed</option>
          <option value="expiring">Expiring</option>
          <option value="low_stock">Low stock</option>
        </select>
      </div>
      {filtered.length ? (
        <ul className="max-h-[22rem] divide-y divide-border overflow-y-auto">
          {filtered.map((a) => {
            const Icon = ALERT_ICONS[a.kind];
            const body = (
              <div className="flex items-start gap-3 px-5 py-3">
                <span
                  className={cn(
                    "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
                    a.tone === "critical"
                      ? "bg-critical/10 text-critical"
                      : "bg-warning/15 text-warning-foreground dark:text-warning",
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-sm font-medium">{a.title}</p>
                    {a.date && (
                      <time className="shrink-0 text-[0.7rem] text-muted-foreground" dateTime={a.date}>
                        {fmtDate(a.date)}
                      </time>
                    )}
                  </div>
                  <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                </div>
              </div>
            );
            return (
              <li key={a.id}>
                {a.link ? (
                  <Link href={a.link} className="block transition-colors hover:bg-muted/50">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="flex items-center justify-between gap-3 px-5 py-6 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <PackageCheck className="size-4 text-success" aria-hidden="true" />
            {items.length ? "No alerts match this date or type filter." : "No open alerts."}
          </span>
          {(dateRange.from || dateRange.to || kindFilter) && (
            <button
              type="button"
              onClick={() => {
                setDateRange(EMPTY_DATE_RANGE);
                setKindFilter("");
              }}
              className="text-xs font-medium text-primary hover:underline"
            >
              Reset
            </button>
          )}
        </div>
      )}
    </Section>
  );
}

const KIND_STYLE: Record<string, string> = {
  production: "bg-[var(--chart-1)]",
  quality: "bg-success",
  quality_fail: "bg-critical",
  shipment: "bg-[var(--chart-2)]",
  delivery: "bg-[var(--chart-2)]",
  recall: "bg-critical",
  receipt: "bg-[var(--chart-3)]",
};

export type ActivityItem = {
  at: string;
  kind: string;
  title: string;
  detail: string;
  ref_type: string;
  ref_id: string;
};

export function ActivityPanel({ items }: { items: ActivityItem[] }) {
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const filtered = useMemo(
    () => items.filter((a) => isInDateRange(a.at, dateRange)),
    [items, dateRange],
  );

  return (
    <Section title="Recent activity" description="Latest events across the records you can access" bodyClassName="p-0">
      <div className="border-b border-border bg-muted/20 px-4 py-2.5">
        <DateFilterBar value={dateRange} onChange={setDateRange} quickPresets={PANEL_PRESETS} compact />
      </div>
      {filtered.length ? (
        <ol className="max-h-[26rem] divide-y divide-border overflow-y-auto">
          {filtered.map((a, i) => {
            const link = hrefForRef(a.ref_type, a.ref_id);
            const body = (
              <div className="flex items-start gap-3 px-5 py-3">
                <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", KIND_STYLE[a.kind] ?? "bg-muted-foreground")} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm">{a.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.detail}</p>
                </div>
                <time className="shrink-0 text-xs text-muted-foreground" dateTime={a.at} title={fmtDate(a.at)}>
                  {fmtAgo(a.at)}
                </time>
              </div>
            );
            return (
              <li key={`${a.ref_id}-${i}`}>
                {link ? (
                  <Link href={link} className="block hover:bg-muted/50">
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState
          title={items.length ? "No activity in selected dates" : "No recent activity"}
          description={items.length ? "Try expanding or resetting the date filter above." : undefined}
        />
      )}
    </Section>
  );
}

export type RecallHistoryItem = {
  id: string | null;
  recall_code: string | null;
  title: string | null;
  severity: string | null;
  status: string | null;
  opened_at: string | null;
  units_affected: number | null;
  units_recovered: number | null;
};

export function RecallHistoryPanel({ items }: { items: RecallHistoryItem[] }) {
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [status, setStatus] = useState("");

  const statuses = useMemo(
    () => [...new Set(items.map((r) => r.status).filter(Boolean) as string[])].sort(),
    [items],
  );

  const filtered = useMemo(
    () =>
      items.filter(
        (r) =>
          (!status || r.status === status) &&
          isInDateRange(r.opened_at, dateRange),
      ),
    [items, status, dateRange],
  );

  return (
    <Section
      title="Recall history"
      description="Investigations and recalls, newest first"
      bodyClassName="p-0"
      actions={
        <Link href="/app/recalls" className="text-xs font-medium text-primary hover:underline">
          View all
        </Link>
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
        <DateFilterBar value={dateRange} onChange={setDateRange} quickPresets={PANEL_PRESETS} compact />
        <select
          aria-label="Filter recall status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-8 rounded-lg border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {humanize(s)}
            </option>
          ))}
        </select>
      </div>
      {filtered.length ? (
        <ul className="max-h-[26rem] divide-y divide-border overflow-y-auto">
          {filtered.map((r) => (
            <li key={r.id ?? r.recall_code} className="flex items-start justify-between gap-4 px-5 py-3.5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-sm">
                  <Code>{r.recall_code}</Code>
                  <StatusBadge status={r.severity} />
                </p>
                <p className="mt-1 truncate text-sm text-muted-foreground">{r.title}</p>
              </div>
              <div className="shrink-0 text-right">
                <StatusBadge status={r.status} />
                <p className="mt-1 text-xs text-muted-foreground">
                  {fmtDate(r.opened_at)}
                  {r.units_affected ? ` · ${fmtInt(r.units_recovered)}/${fmtInt(r.units_affected)}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          title={items.length ? "No recalls in selected dates" : "No recalls on record"}
          description={items.length ? "Adjust the date range or status filter above." : undefined}
        />
      )}
    </Section>
  );
}

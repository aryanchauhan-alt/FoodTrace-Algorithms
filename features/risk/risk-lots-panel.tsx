"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { DateFilterBar } from "@/components/data/date-filter";
import { EmptyState } from "@/components/data/empty-state";
import { EMPTY_DATE_RANGE, isInDateRange, type DateRangeValue } from "@/lib/date-filter";
import { fmtDate } from "@/lib/format";
import { href } from "@/lib/links";
import { cn } from "@/lib/utils";

type Factor = { feature: string; value: string; weight: number };

export type RiskLotRow = {
  lot_id: string;
  lot_code: string;
  ingredient: string;
  supplier: string;
  status: string;
  received_date: string | null;
  p_fail: number;
  risk_band: string;
  factors: unknown;
};

const FEATURE: Record<string, string> = {
  supplier: "Supplier",
  category: "Ingredient type",
  late: "Delivery",
  qty: "Quantity",
};
const VALUE: Record<string, string> = {
  late: "arrived late",
  on_time: "on time",
  short: "short-delivered",
  full: "full quantity",
};
const pct = (v: number) => (v > 0 && v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);

function LotList({ lots }: { lots: RiskLotRow[] }) {
  return (
    <ul className="grid gap-2">
      {lots.map((l) => (
        <li key={l.lot_id}>
          <Link
            href={href.ingredientLot(l.lot_id)}
            className="grid gap-3 rounded-2xl border border-border bg-card/60 p-4 transition hover:border-primary sm:grid-cols-[6rem_minmax(0,1fr)_minmax(0,1.3fr)] sm:items-center"
          >
            <span
              className={cn(
                "display text-4xl",
                l.risk_band === "high"
                  ? "text-critical"
                  : l.risk_band === "medium"
                    ? "text-warning"
                    : "text-muted-foreground",
              )}
            >
              {pct(l.p_fail)}
            </span>
            <span className="min-w-0">
              <span className="block font-mono text-sm">
                {l.lot_code}{" "}
                <span className="text-muted-foreground">
                  · {l.status}
                  {l.received_date ? ` · ${fmtDate(l.received_date)}` : ""}
                </span>
              </span>
              <span className="block truncate text-sm text-muted-foreground">
                {l.ingredient} · {l.supplier}
              </span>
            </span>
            <span className="flex flex-wrap gap-1.5">
              {(l.factors as Factor[]).map((f) => (
                <span
                  key={f.feature}
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-xs",
                    f.weight > 0.3
                      ? "border-critical/50 text-critical"
                      : f.weight < -0.3
                        ? "border-success/40 text-success"
                        : "border-border text-muted-foreground",
                  )}
                >
                  {FEATURE[f.feature] ?? f.feature}: {f.feature === "supplier" ? "history" : VALUE[f.value] ?? f.value}{" "}
                  {f.weight > 0 ? "+" : "−"}
                  {Math.abs(f.weight).toFixed(1)}
                </span>
              ))}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function RiskLotsExplorer({ lots }: { lots: RiskLotRow[] }) {
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [band, setBand] = useState<string>("");

  const filtered = useMemo(
    () =>
      lots.filter(
        (l) =>
          (!band || l.risk_band === band) &&
          isInDateRange(l.received_date, dateRange),
      ),
    [lots, band, dateRange],
  );

  const watch = filtered.filter((l) => l.status === "pending" || l.status === "quarantined").slice(0, 8);
  const top = filtered.slice(0, 12);

  return (
    <div className="grid gap-10">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card/70 px-4 py-3">
        <DateFilterBar value={dateRange} onChange={setDateRange} />
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Risk band filter">
          {(["", "high", "medium", "low"] as const).map((b) => (
            <button
              key={b || "all"}
              type="button"
              onClick={() => setBand(b)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors",
                band === b
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary/60 hover:text-foreground",
              )}
            >
              {b || "All bands"}
            </button>
          ))}
        </div>
      </div>

      {!filtered.length ? (
        <EmptyState title="No lots match this date or risk filter" description="Adjust or clear the date range above." />
      ) : (
        <>
          {watch.length > 0 && (
            <section className="grid gap-4">
              <div>
                <p className="eyebrow">Not yet cleared</p>
                <h2 className="display mt-2 text-3xl">Test these first</h2>
              </div>
              <LotList lots={watch} />
            </section>
          )}

          <section className="grid gap-4">
            <div>
              <p className="eyebrow">All lots ({filtered.length} matching)</p>
              <h2 className="display mt-2 text-3xl">Highest predicted risk</h2>
            </div>
            <LotList lots={top} />
          </section>
        </>
      )}
    </div>
  );
}

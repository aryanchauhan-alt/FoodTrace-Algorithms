"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowDownUp, CalendarClock, Layers, Sparkles } from "lucide-react";
import { selectClass } from "@/components/forms/form-dialog";
import { ChartTooltip, axisProps } from "@/components/charts/chart-kit";
import {
  compareFefoVsKnapsackDp, radixSortLots, runSortingScalingBenchmark, scheduleLabInspections,
  type InspectionJob, type SortableLot, type StockLotCandidate,
} from "@/lib/algorithms/dp-sorting";
import { fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";

export function DpSortingPanel({
  stockLots,
  products,
  inspectionJobs,
  sortableLots,
}: {
  stockLots: StockLotCandidate[];
  products: { id: string; name: string }[];
  inspectionJobs: InspectionJob[];
  sortableLots: SortableLot[];
}) {
  const [productName, setProductName] = useState(products[0]?.name ?? "");
  const [targetUnits, setTargetUnits] = useState(2500);

  const productLots = useMemo(
    () => (productName ? stockLots.filter((l) => l.productName === productName) : stockLots),
    [stockLots, productName],
  );
  const maxAvailable = useMemo(
    () => Math.max(500, productLots.reduce((a, b) => a + b.quantity, 0)),
    [productLots],
  );

  const effectiveTarget = Math.min(targetUnits, maxAvailable);

  const alloc = useMemo(
    () => compareFefoVsKnapsackDp(productLots.length ? productLots : stockLots, effectiveTarget),
    [productLots, stockLots, effectiveTarget],
  );

  const schedule = useMemo(() => scheduleLabInspections(inspectionJobs), [inspectionJobs]);
  const radix = useMemo(() => radixSortLots(sortableLots), [sortableLots]);
  const scaling = useMemo(() => runSortingScalingBenchmark(), []);

  return (
    <div className="grid gap-6">
      {/* 1. Greedy FEFO vs Bounded Knapsack DP */}
      <section className="rounded-2xl border border-border bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow">Unit II Dynamic Programming vs Greedy Strategy</p>
            <h2 className="mt-1 font-heading text-xl">Bounded Knapsack DP vs Greedy FEFO Stock Allocation</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Compares FoodTrace&apos;s baseline Greedy FEFO (earliest expiry first) against a Knapsack DP optimizer minimizing risk exposure & warehouse splits.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <select
              aria-label="Filter product"
              className={selectClass}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            >
              <option value="">All Products</option>
              {products.map((p) => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Order:
              <input
                type="range"
                min={200}
                max={maxAvailable}
                step={100}
                value={effectiveTarget}
                onChange={(e) => setTargetUnits(Number(e.target.value))}
                className="accent-primary"
              />
              <span className="font-mono text-foreground">{fmtInt(effectiveTarget)} u</span>
            </label>
          </div>
        </div>

        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {[alloc.greedy, alloc.dp].map((plan) => {
            const isDp = plan.method === "Knapsack DP";
            return (
              <div
                key={plan.method}
                className={cn(
                  "rounded-xl border p-4",
                  isDp ? "border-primary/50 bg-primary/5" : "border-border bg-muted/25",
                )}
              >
                <div className="flex items-center justify-between">
                  <h3 className={cn("font-heading text-lg", isDp ? "text-primary" : "text-foreground")}>
                    {plan.method}
                  </h3>
                  <span className="font-mono text-xs text-muted-foreground">
                    {plan.elapsedMs} ms · {fmtInt(plan.dpStatesEvaluated)} states
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-lg bg-card/80 p-2.5">
                    <p className="text-muted-foreground">Risk Exposure</p>
                    <p className={cn("mt-0.5 font-heading text-xl", isDp ? "text-success" : "text-warning")}>
                      {plan.weightedRiskExposure}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-card/80 p-2.5">
                    <p className="text-muted-foreground">Lots Touched</p>
                    <p className="mt-0.5 font-heading text-xl">{plan.lotsTouched}</p>
                  </div>
                  <div className="rounded-lg bg-card/80 p-2.5">
                    <p className="text-muted-foreground">Units Filled</p>
                    <p className="mt-0.5 font-heading text-xl">{fmtInt(plan.totalUnits)}</p>
                  </div>
                </div>
                <ul className="mt-3 grid max-h-44 gap-1.5 overflow-y-auto text-xs">
                  {plan.picks.map((p) => (
                    <li key={`${p.lotCode}-${p.warehouseName}`} className="flex items-center justify-between rounded-lg bg-card/70 px-3 py-1.5">
                      <span className="font-mono">
                        {p.lotCode} <span className="text-muted-foreground">· {p.warehouseName} ({p.daysToExpiry}d)</span>
                      </span>
                      <span className="font-mono">
                        {fmtInt(p.takeUnits)} u · <span className={p.riskScore > 0.2 ? "text-critical" : "text-success"}>{Math.round(p.riskScore * 100)}% risk</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* DP State Table Heatmap Preview */}
        <div className="mt-4 rounded-xl border border-border bg-[#070c0a] p-4">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Layers className="size-3.5 text-primary" /> DP Memoization Table Preview dp[i][w] (Rows = Lots, Cols = Capacity Buckets)
          </p>
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[10px]">
              <tbody>
                {alloc.dpTablePreview.map((row, rIdx) => (
                  <tr key={rIdx}>
                    <td className="pr-2 text-muted-foreground">i={rIdx}</td>
                    {row.map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className={cn(
                          "border border-border/40 px-2 py-1 text-center",
                          val < 0 ? "text-muted-foreground/40" : "bg-primary/10 text-primary",
                        )}
                      >
                        {val < 0 ? "∞" : val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* 2. Weighted Interval Scheduling DP vs Greedy + 3. Radix Sort */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Weighted Interval Scheduling Gantt */}
        <section className="rounded-2xl border border-border bg-card/80 p-5">
          <p className="eyebrow">Unit II Weighted Interval Scheduling DP vs Greedy Activity Selection</p>
          <h3 className="mt-1 font-heading text-lg">Lab Inspection Scheduling by Risk Weight</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Greedy picks earliest-finish tests ({schedule.greedy.count} tests, risk caught: <strong>{schedule.greedy.totalRiskCaught}</strong>).
            DP recurrence OPT[j] = max(w_j + OPT[p(j)], OPT[j-1]) catches{" "}
            <strong className="text-primary">{schedule.dp.totalRiskCaught}</strong> total risk across {schedule.dp.count} non-overlapping slots.
          </p>

          <div className="mt-4 grid gap-2">
            {inspectionJobs.slice(0, 10).map((job) => {
              const inGreedy = schedule.greedy.jobs.some((g) => g.id === job.id);
              const inDp = schedule.dp.jobs.some((d) => d.id === job.id);
              const leftPct = (job.startHour / 20) * 100;
              const widthPct = Math.max(10, ((job.endHour - job.startHour) / 20) * 100);
              return (
                <div key={job.id} className="grid grid-cols-[120px_1fr_56px] items-center gap-2 text-[11px]">
                  <span className="truncate font-mono text-muted-foreground">{job.lotCode}</span>
                  <div className="relative h-6 rounded bg-muted/40">
                    <div
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className={cn(
                        "absolute top-0.5 bottom-0.5 flex items-center justify-center rounded px-1.5 font-mono text-[10px] font-semibold",
                        inDp && inGreedy
                          ? "bg-emerald-500/30 text-emerald-200 border border-emerald-400/50"
                          : inDp
                            ? "bg-primary/30 text-primary border border-primary/60"
                            : inGreedy
                              ? "bg-amber-500/25 text-amber-200 border border-amber-400/50"
                              : "bg-card text-muted-foreground border border-border",
                      )}
                    >
                      {job.startHour}–{job.endHour}h
                    </div>
                  </div>
                  <span className="text-right font-mono text-xs">w={job.riskWeight}</span>
                </div>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-4 text-[11px] text-muted-foreground">
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary" /> DP Optimal Only</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-emerald-400" /> Both DP & Greedy</span>
            <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-amber-400" /> Greedy Only</span>
          </div>
        </section>

        {/* LSD Radix Sort O(d(n+k)) */}
        <section className="rounded-2xl border border-border bg-card/80 p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="eyebrow">Unit II Linear-Time Sorting (Counting & LSD Radix Sort)</p>
              <h3 className="mt-1 font-heading text-lg">Composite Lot Priority Indexer ({radix.passes} Base-256 Passes)</h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 font-mono text-xs text-primary">
              <ArrowDownUp className="size-3" /> {radix.elapsedMs} ms
            </span>
          </div>

          <div className="mt-4 h-48 min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={scaling}>
                <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                <XAxis dataKey="n" {...axisProps} />
                <YAxis {...axisProps} />
                <Tooltip content={<ChartTooltip valueSuffix=" ms" />} />
                <Line type="monotone" dataKey="radixMs" name="LSD Radix Sort O(d(n+k))" stroke="#c6f432" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="comparisonMs" name="Comparison Sort O(n log n)" stroke="#5a8bcc" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-muted/20 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <CalendarClock className="size-3.5 text-primary" /> Top 5 Radix-Sorted Priority Lots (Composite Key: Risk + Expiry)
            </p>
            <ul className="grid gap-1 text-xs">
              {radix.sorted.slice(0, 5).map((l) => (
                <li key={l.id} className="flex items-center justify-between rounded bg-card/70 px-2.5 py-1">
                  <span className="font-mono">{l.lotCode} · {l.ingredient}</span>
                  <span className="font-mono text-warning">{l.riskPct}% risk · {l.expiryDays}d</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-2.5">
              <Sparkles className="size-4 text-primary" />
              <span>Greedy Caught: <strong>{schedule.greedy.totalRiskCaught}</strong></span>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 p-2.5">
              <Sparkles className="size-4 text-primary" />
              <span>DP Caught: <strong className="text-primary">{schedule.dp.totalRiskCaught}</strong></span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

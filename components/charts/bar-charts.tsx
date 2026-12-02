"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, Legend, axisProps } from "@/components/charts/chart-kit";
import { fmtInt, fmtShortDate } from "@/lib/format";

export type SeriesSpec = { key: string; label: string; color: string };

/**
 * Vertical bars over time. One series → plain bars; several → stacked with a 2px surface gap.
 * Single axis only. Hover tooltip on every bar; a legend whenever there are ≥ 2 series.
 */
export function TimeBars({
  data, series, height = 240, xKey = "period", ariaLabel,
}: { data: Record<string, string | number>[]; series: SeriesSpec[]; height?: number; xKey?: string; ariaLabel: string }) {
  const stacked = series.length > 1;
  return (
    <figure aria-label={ariaLabel} className="grid gap-3">
      {stacked && <Legend items={series.map((s) => ({ label: s.label, color: s.color }))} />}
      <div style={{ height }} role="img" aria-label={ariaLabel}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 4, left: -12, bottom: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
            <XAxis dataKey={xKey} {...axisProps} tickFormatter={(v) => fmtShortDate(String(v))} minTickGap={18} />
            <YAxis {...axisProps} tickFormatter={(v) => fmtInt(Number(v))} width={52} />
            <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                     content={<ChartTooltip labelFormatter={(l) => `Week of ${fmtShortDate(String(l))}`} />} />
            {series.map((s, i) => (
              <Bar key={s.key} dataKey={s.key} name={s.label} stackId={stacked ? "a" : undefined} fill={s.color}
                   stroke="var(--card)" strokeWidth={stacked ? 1 : 0}
                   radius={!stacked || i === series.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={28} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

/** Horizontal magnitude bars (one hue) with the value printed at the bar end. */
export function RankBars({
  data, color = "var(--chart-1)", height, valueSuffix = "", ariaLabel,
}: { data: { label: string; value: number }[]; color?: string; height?: number; valueSuffix?: string; ariaLabel: string }) {
  const h = height ?? Math.max(120, data.length * 34);
  return (
    <div style={{ height: h }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, left: 0, bottom: 0 }} barCategoryGap="28%">
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="label" {...axisProps} width={150} tick={{ fill: "var(--foreground)", fontSize: 12 }} />
          <Tooltip cursor={{ fill: "var(--muted)", opacity: 0.6 }} content={<ChartTooltip valueSuffix={valueSuffix} />} />
          <Bar dataKey="value" name="Value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={18}
               label={{ position: "right", fill: "var(--muted-foreground)", fontSize: 11,
                        formatter: (v: unknown) => `${fmtInt(Number(v))}${valueSuffix}` }} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

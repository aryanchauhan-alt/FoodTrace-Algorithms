"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, axisProps } from "@/components/charts/chart-kit";
import { fmtShortDate } from "@/lib/format";

/** Single-series rate line (2px) with crosshair tooltip. */
export function RateLine({
  data, dataKey, label, color = "var(--chart-1)", height = 200, suffix = "%", ariaLabel, domain,
}: { data: Record<string, string | number | null>[]; dataKey: string; label: string; color?: string; height?: number;
     suffix?: string; ariaLabel: string; domain?: [number, number] }) {
  return (
    <div style={{ height }} role="img" aria-label={ariaLabel}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <XAxis dataKey="period" {...axisProps} tickFormatter={(v) => fmtShortDate(String(v))} minTickGap={18} />
          <YAxis {...axisProps} width={44} domain={domain} tickFormatter={(v) => `${v}${suffix}`} />
          <Tooltip cursor={{ stroke: "var(--border)" }}
                   content={<ChartTooltip valueSuffix={suffix} labelFormatter={(l) => `Week of ${fmtShortDate(String(l))}`} />} />
          <Line type="monotone" dataKey={dataKey} name={label} stroke={color} strokeWidth={2} dot={false}
                activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} connectNulls />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

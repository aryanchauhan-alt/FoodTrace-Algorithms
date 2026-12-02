"use client";

import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip, axisProps } from "@/components/charts/chart-kit";
import { fmtDateTime } from "@/lib/format";
import { format, parseISO } from "date-fns";

/** Reefer telemetry with the allowed band shaded; readings outside it are drawn as critical dots. */
export function TemperatureChart({ readings, min, max }: { readings: { recorded_at: string; temperature_c: number }[]; min: number; max: number }) {
  const data = readings.map((r) => ({ t: r.recorded_at, temp: Number(r.temperature_c) }));
  const lo = Math.min(min - 2, ...data.map((d) => d.temp - 1));
  const hi = Math.max(max + 2, ...data.map((d) => d.temp + 1));
  return (
    <div className="h-56" role="img" aria-label={`Shipment temperature readings; allowed range ${min} to ${max} °C`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" />
          <ReferenceArea y1={min} y2={max} fill="var(--success)" fillOpacity={0.08} />
          <XAxis dataKey="t" {...axisProps} tickFormatter={(v) => format(parseISO(String(v)), "HH:mm")} minTickGap={24} />
          <YAxis {...axisProps} width={44} domain={[Math.floor(lo), Math.ceil(hi)]} tickFormatter={(v) => `${v}°`} />
          <Tooltip cursor={{ stroke: "var(--border)" }} content={<ChartTooltip valueSuffix=" °C" labelFormatter={(l) => fmtDateTime(String(l))} />} />
          <Line type="monotone" dataKey="temp" name="Temperature" stroke="var(--chart-2)" strokeWidth={2}
                dot={(p: { cx?: number; cy?: number; payload?: { temp: number }; index?: number }) => {
                  const out = p.payload && (p.payload.temp > max || p.payload.temp < min);
                  return out ? <circle key={p.index} cx={p.cx} cy={p.cy} r={4} fill="var(--critical)" stroke="var(--card)" strokeWidth={2} />
                             : <g key={p.index} />;
                }}
                activeDot={{ r: 4, stroke: "var(--card)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

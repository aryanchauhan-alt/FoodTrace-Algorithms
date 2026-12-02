"use client";

import { fmtInt } from "@/lib/format";


export const axisProps = {
  tick: { fill: "var(--muted-foreground)", fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

type TooltipPayload = { name?: string | number; value?: number | string; color?: string; dataKey?: string | number };

/** Recessive, text-token tooltip; the coloured swatch carries identity, numbers stay in ink. */
export function ChartTooltip({
  active, payload, label, labelFormatter, valueSuffix = "",
}: { active?: boolean; payload?: TooltipPayload[]; label?: string | number; labelFormatter?: (l: string | number) => string; valueSuffix?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="min-w-36 rounded-lg border border-border bg-popover px-3 py-2 text-xs shadow-lg">
      {label != null && <p className="mb-1.5 font-medium text-foreground">{labelFormatter ? labelFormatter(label) : label}</p>}
      <ul className="grid gap-1">
        {payload.map((p) => (
          <li key={String(p.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2 rounded-sm" style={{ background: p.color }} aria-hidden="true" />{p.name}
            </span>
            <span className="font-medium tabular-nums text-foreground">{typeof p.value === "number" ? fmtInt(p.value) : p.value}{valueSuffix}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: i.color }} aria-hidden="true" />{i.label}
        </li>
      ))}
    </ul>
  );
}

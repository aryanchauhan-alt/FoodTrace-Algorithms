"use client";

import { useMemo, useState } from "react";
import { DateFilterBar, type DateFieldOption } from "@/components/data/date-filter";
import { EmptyState } from "@/components/data/empty-state";
import {
  EMPTY_DATE_RANGE,
  formatDateRangeLabel,
  isDateFilterActive,
  isInDateRange,
  type DatePresetKey,
  type DateRangeValue,
} from "@/lib/date-filter";

const DETAIL_PRESETS: Exclude<DatePresetKey, "custom">[] = ["all", "today", "7d", "30d", "90d"];

export type DateSimpleRow = {
  id: string;
  date: string | null | undefined;
  secondaryDate?: string | null | undefined;
  /** Must match exact `<tr>` element rendered cleanly inside Server or Client component. */
  tr: React.ReactNode;
};

/**
 * Wraps server-rendered table rows with a sleek client-side date filter bar
 * (used on Farm, Supplier, Ingredient, Product, Warehouse, and Retailer detail pages).
 */
export function DateSimpleTable({
  caption,
  headers,
  rows,
  empty = "No records",
  dateFields,
}: {
  caption: string;
  headers: { label: string; className?: string }[];
  rows: DateSimpleRow[];
  empty?: string;
  dateFields?: DateFieldOption[];
}) {
  const [range, setRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [field, setField] = useState(dateFields?.[0]?.key ?? "primary");

  const active = isDateFilterActive(range);
  const filtered = useMemo(() => {
    if (!active) return rows;
    return rows.filter((r) => {
      const target = field === "secondary" ? r.secondaryDate : r.date;
      return isInDateRange(target, range);
    });
  }, [rows, active, field, range]);

  if (!rows.length) return <EmptyState title={empty} />;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
        <DateFilterBar
          value={range}
          onChange={setRange}
          quickPresets={DETAIL_PRESETS}
          dateFields={dateFields}
          dateField={field}
          onDateFieldChange={setField}
          compact
        />
        <span className="text-xs text-muted-foreground tabular-nums">
          {filtered.length} of {rows.length}
        </span>
      </div>
      {filtered.length === 0 ? (
        <EmptyState
          title={`No records in ${formatDateRangeLabel(range)}`}
          description="Try clearing or expanding the date range."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr className="border-b border-border">
                {headers.map((h) => (
                  <th
                    key={h.label}
                    scope="col"
                    className={h.className ?? "h-9 px-4 text-left text-xs font-medium whitespace-nowrap text-muted-foreground"}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>{filtered.map((r) => r.tr)}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

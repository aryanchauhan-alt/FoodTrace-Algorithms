"use client";

import { useMemo, useState } from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DATE_PRESETS,
  EMPTY_DATE_RANGE,
  QUICK_TABLE_PRESETS,
  formatDateRangeLabel,
  isDateFilterActive,
  presetToRange,
  type DatePresetKey,
  type DateRangeValue,
} from "@/lib/date-filter";
import { cn } from "@/lib/utils";

export type DateFieldOption = {
  key: string;
  label: string;
};

const WEEKDAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const POPOVER_PRESETS: Exclude<DatePresetKey, "custom">[] = [
  "all",
  "today",
  "yesterday",
  "7d",
  "30d",
  "90d",
  "180d",
  "this_month",
  "last_month",
  "this_year",
];

function buildCalendarDays(month: Date) {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
  const days: Date[] = [];
  let cur = start;
  while (cur <= end) {
    days.push(cur);
    cur = addDays(cur, 1);
  }
  return days;
}

/**
 * Stripe/Linear-inspired date filter bar:
 * inline quick preset pills + interactive calendar range popover (clicks or typed From/To dates) + optional date-field selector.
 */
export function DateFilterBar({
  value,
  onChange,
  quickPresets = QUICK_TABLE_PRESETS,
  dateFields,
  dateField,
  onDateFieldChange,
  className,
  compact = false,
}: {
  value: DateRangeValue;
  onChange: (next: DateRangeValue) => void;
  quickPresets?: Exclude<DatePresetKey, "custom">[];
  dateFields?: DateFieldOption[];
  dateField?: string;
  onDateFieldChange?: (field: string) => void;
  className?: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const [draft, setDraft] = useState<DateRangeValue>(value);
  const [viewMonth, setViewMonth] = useState<Date>(() =>
    value.to ? parseISO(value.to) : value.from ? parseISO(value.from) : new Date(),
  );

  const active = isDateFilterActive(value);
  const isCustomOrExtended =
    active && (value.preset === "custom" || !quickPresets.includes(value.preset as Exclude<DatePresetKey, "custom">));

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen) {
      setDraft(value);
      setHoverDay(null);
      setViewMonth(value.to ? parseISO(value.to) : value.from ? parseISO(value.from) : new Date());
    }
  };

  const handleDayClick = (dayIso: string) => {
    // First click (or clicking after complete range) starts a new selection; second click completes the interval.
    if (!draft.from || (draft.from && draft.to)) {
      setDraft({ preset: "custom", from: dayIso, to: "" });
      return;
    }
    if (dayIso < draft.from) {
      setDraft({ preset: "custom", from: dayIso, to: draft.from });
    } else {
      setDraft({ preset: "custom", from: draft.from, to: dayIso });
    }
  };

  const applyDraft = () => {
    if (!draft.from && !draft.to) {
      onChange(EMPTY_DATE_RANGE);
      setOpen(false);
      return;
    }
    const from = draft.from || draft.to;
    const to = draft.to || draft.from;
    const ordered = from <= to ? { from, to } : { from: to, to: from };
    onChange({ preset: draft.preset === "all" ? "custom" : draft.preset, ...ordered });
    setOpen(false);
  };

  const calendarDays = useMemo(() => buildCalendarDays(viewMonth), [viewMonth]);
  const today = useMemo(() => new Date(), []);

  const previewEnd = draft.from && !draft.to && hoverDay ? hoverDay : draft.to;
  const selStart = draft.from && previewEnd ? (draft.from <= previewEnd ? draft.from : previewEnd) : draft.from;
  const selEnd = draft.from && previewEnd ? (draft.from <= previewEnd ? previewEnd : draft.from) : previewEnd;

  return (
    <div className={cn("flex flex-wrap items-center gap-1.5", className)}>
      {dateFields && dateFields.length > 1 && onDateFieldChange && (
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {!compact && <span className="hidden sm:inline">By</span>}
          <select
            aria-label="Date field"
            value={dateField}
            onChange={(e) => onDateFieldChange(e.target.value)}
            className="h-8 rounded-lg border border-input bg-background px-2 text-xs font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {dateFields.map((f) => (
              <option key={f.key} value={f.key}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div
        role="group"
        aria-label="Quick date filters"
        className="inline-flex flex-wrap items-center rounded-lg border border-border bg-background/70 p-0.5"
      >
        {quickPresets.map((presetKey) => {
          const meta = DATE_PRESETS.find((p) => p.key === presetKey)!;
          const selected = value.preset === presetKey;
          return (
            <button
              key={presetKey}
              type="button"
              onClick={() => onChange(presetToRange(presetKey))}
              aria-pressed={selected}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {meta.shortLabel}
            </button>
          );
        })}
      </div>

      <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        <PopoverPrimitive.Trigger
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
            isCustomOrExtended
              ? "border-primary bg-primary/10 text-primary"
              : active
                ? "border-border bg-card text-foreground hover:border-primary/60"
                : "border-border bg-background/70 text-muted-foreground hover:border-primary/60 hover:text-foreground",
          )}
        >
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="max-w-[11rem] truncate">
            {active ? formatDateRangeLabel(value) : compact ? "Custom" : "Pick dates"}
          </span>
          <ChevronDown className="size-3 shrink-0 opacity-60" aria-hidden="true" />
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Positioner side="bottom" align="end" sideOffset={6} className="z-50 outline-none">
            <PopoverPrimitive.Popup className="z-50 w-[min(94vw,540px)] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none">
              <div className="grid sm:grid-cols-[152px_1fr]">
                {/* Preset column */}
                <div className="flex flex-wrap gap-1 border-b border-border bg-muted/30 p-2 sm:flex-col sm:flex-nowrap sm:border-r sm:border-b-0">
                  <p className="hidden px-2 py-1 text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-muted-foreground sm:block">
                    Presets
                  </p>
                  {POPOVER_PRESETS.map((k) => {
                    const p = DATE_PRESETS.find((x) => x.key === k)!;
                    const selected = draft.preset === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          const next = presetToRange(k);
                          onChange(next);
                          setOpen(false);
                        }}
                        className={cn(
                          "rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "text-foreground/85 hover:bg-muted",
                        )}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                {/* Interactive calendar + exact From / To inputs */}
                <div className="p-3">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Previous month"
                      onClick={() => setViewMonth((m) => subMonths(m, 1))}
                    >
                      <ChevronLeft className="size-4" />
                    </Button>
                    <button
                      type="button"
                      onClick={() => setViewMonth(new Date())}
                      className="rounded px-2 py-0.5 text-sm font-medium hover:bg-muted"
                      title="Jump to current month"
                    >
                      {format(viewMonth, "MMMM yyyy")}
                    </button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Next month"
                      onClick={() => setViewMonth((m) => addMonths(m, 1))}
                    >
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>

                  <div className="grid grid-cols-7 gap-y-1 text-center text-[0.68rem] font-medium text-muted-foreground">
                    {WEEKDAYS.map((w) => (
                      <div key={w} className="py-1">
                        {w}
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-7 gap-y-0.5 text-center" onMouseLeave={() => setHoverDay(null)}>
                    {calendarDays.map((day) => {
                      const dayIso = format(day, "yyyy-MM-dd");
                      const inMonth = isSameMonth(day, viewMonth);
                      const isToday = isSameDay(day, today);
                      const isStart = Boolean(selStart && dayIso === selStart);
                      const isEnd = Boolean(selEnd && dayIso === selEnd);
                      const inRange = Boolean(selStart && selEnd && dayIso > selStart && dayIso < selEnd);

                      return (
                        <button
                          key={dayIso}
                          type="button"
                          onClick={() => handleDayClick(dayIso)}
                          onMouseEnter={() => {
                            if (draft.from && !draft.to) setHoverDay(dayIso);
                          }}
                          className={cn(
                            "relative h-8 text-xs tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            !inMonth && "text-muted-foreground/45",
                            inRange && "bg-primary/15 text-foreground",
                            (isStart || isEnd) &&
                              "z-10 rounded-md bg-primary font-semibold text-primary-foreground shadow-xs",
                            !isStart && !isEnd && !inRange && "rounded-md hover:bg-muted",
                            isToday && !isStart && !isEnd && "ring-1 ring-primary/50",
                          )}
                        >
                          {format(day, "d")}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
                    <label className="grid gap-1 text-[0.7rem] font-medium text-muted-foreground">
                      From date
                      <input
                        type="date"
                        value={draft.from}
                        max={draft.to || undefined}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, preset: "custom", from: e.target.value }))
                        }
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </label>
                    <label className="grid gap-1 text-[0.7rem] font-medium text-muted-foreground">
                      To date
                      <input
                        type="date"
                        value={draft.to}
                        min={draft.from || undefined}
                        onChange={(e) =>
                          setDraft((d) => ({ ...d, preset: "custom", to: e.target.value }))
                        }
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    </label>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft(EMPTY_DATE_RANGE);
                        onChange(EMPTY_DATE_RANGE);
                        setOpen(false);
                      }}
                      className="text-xs font-medium text-muted-foreground hover:text-foreground"
                    >
                      Clear dates
                    </button>
                    <div className="flex items-center gap-1.5">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
                        Cancel
                      </Button>
                      <Button type="button" size="sm" onClick={applyDraft}>
                        Apply range
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            </PopoverPrimitive.Popup>
          </PopoverPrimitive.Positioner>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>

      {active && (
        <button
          type="button"
          onClick={() => onChange(EMPTY_DATE_RANGE)}
          title="Clear date filter"
          aria-label="Clear date filter"
          className="inline-flex h-8 items-center gap-1 rounded-lg border border-border px-2 text-xs text-muted-foreground transition-colors hover:border-destructive/50 hover:text-foreground"
        >
          <X className="size-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Reset</span>
        </button>
      )}
    </div>
  );
}

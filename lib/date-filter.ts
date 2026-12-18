import {
  endOfMonth,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfYear,
  subDays,
  subMonths,
} from "date-fns";

export type DatePresetKey =
  | "all"
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "90d"
  | "180d"
  | "365d"
  | "this_month"
  | "last_month"
  | "this_year"
  | "custom";

export type DateRangeValue = {
  preset: DatePresetKey;
  from: string; // YYYY-MM-DD or ""
  to: string; // YYYY-MM-DD or ""
};

export const EMPTY_DATE_RANGE: DateRangeValue = { preset: "all", from: "", to: "" };

export const DATE_PRESETS: { key: Exclude<DatePresetKey, "custom">; label: string; shortLabel: string }[] = [
  { key: "all", label: "All dates", shortLabel: "All" },
  { key: "today", label: "Today", shortLabel: "Today" },
  { key: "yesterday", label: "Yesterday", shortLabel: "Yesterday" },
  { key: "7d", label: "Last 7 days", shortLabel: "7D" },
  { key: "30d", label: "Last 30 days", shortLabel: "30D" },
  { key: "90d", label: "Last 90 days", shortLabel: "90D" },
  { key: "180d", label: "Last 6 months", shortLabel: "6M" },
  { key: "365d", label: "Last 12 months", shortLabel: "12M" },
  { key: "this_month", label: "This month", shortLabel: "Month" },
  { key: "last_month", label: "Last month", shortLabel: "Last mo" },
  { key: "this_year", label: "This year", shortLabel: "Year" },
];

export const QUICK_TABLE_PRESETS: Exclude<DatePresetKey, "custom">[] = ["all", "today", "7d", "30d", "90d", "this_year"];

const iso = (d: Date) => format(d, "yyyy-MM-dd");
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function presetToRange(preset: Exclude<DatePresetKey, "custom">, now = new Date()): DateRangeValue {
  const today = iso(now);
  switch (preset) {
    case "all":
      return { preset: "all", from: "", to: "" };
    case "today":
      return { preset: "today", from: today, to: today };
    case "yesterday": {
      const y = iso(subDays(now, 1));
      return { preset: "yesterday", from: y, to: y };
    }
    case "7d":
      return { preset: "7d", from: iso(subDays(now, 7)), to: today };
    case "30d":
      return { preset: "30d", from: iso(subDays(now, 30)), to: today };
    case "90d":
      return { preset: "90d", from: iso(subDays(now, 90)), to: today };
    case "180d":
      return { preset: "180d", from: iso(subDays(now, 180)), to: today };
    case "365d":
      return { preset: "365d", from: iso(subDays(now, 365)), to: today };
    case "this_month":
      return { preset: "this_month", from: iso(startOfMonth(now)), to: today };
    case "last_month": {
      const prev = subMonths(now, 1);
      return { preset: "last_month", from: iso(startOfMonth(prev)), to: iso(endOfMonth(prev)) };
    }
    case "this_year":
      return { preset: "this_year", from: iso(startOfYear(now)), to: today };
  }
}

/** Normalizes ISO timestamps or date strings into YYYY-MM-DD calendar days for comparison. */
export function normalizeIsoDay(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (value instanceof Date) return isValid(value) ? iso(value) : null;
  const trimmed = value.trim();
  if (ISO_DAY_RE.test(trimmed)) return trimmed;
  const parsed = parseISO(trimmed);
  if (isValid(parsed)) return iso(parsed);
  return ISO_DAY_RE.test(trimmed.slice(0, 10)) ? trimmed.slice(0, 10) : null;
}

export function isDateFilterActive(range: DateRangeValue): boolean {
  return Boolean(range.from || range.to);
}

export function isInDateRange(value: string | Date | null | undefined, range: DateRangeValue): boolean {
  if (!range.from && !range.to) return true;
  const day = normalizeIsoDay(value);
  if (!day) return false;
  if (range.from && day < range.from) return false;
  if (range.to && day > range.to) return false;
  return true;
}

export function formatDateRangeLabel(range: DateRangeValue): string {
  if (!range.from && !range.to) return "All dates";
  const fmt = (d: string) => {
    const p = parseISO(d);
    return isValid(p) ? format(p, "d MMM yyyy") : d;
  };
  const fmtShort = (d: string) => {
    const p = parseISO(d);
    return isValid(p) ? format(p, "d MMM") : d;
  };
  if (range.from && range.to) {
    if (range.from === range.to) return fmt(range.from);
    if (range.from.slice(0, 4) === range.to.slice(0, 4)) {
      return `${fmtShort(range.from)} – ${fmt(range.to)}`;
    }
    return `${fmt(range.from)} – ${fmt(range.to)}`;
  }
  if (range.from) return `From ${fmt(range.from)}`;
  return `Until ${fmt(range.to)}`;
}

export function parseDateRangeParams(
  params: { range?: unknown; from?: unknown; to?: unknown },
  defaultPreset: Exclude<DatePresetKey, "custom"> = "all",
): DateRangeValue {
  const from = typeof params.from === "string" && ISO_DAY_RE.test(params.from) ? params.from : "";
  const to = typeof params.to === "string" && ISO_DAY_RE.test(params.to) ? params.to : "";
  if (from || to) {
    const safeFrom = from && to && from > to ? to : from;
    const safeTo = from && to && from > to ? from : to;
    const preset =
      typeof params.range === "string" && DATE_PRESETS.some((p) => p.key === params.range)
        ? (params.range as DatePresetKey)
        : "custom";
    return { preset, from: safeFrom, to: safeTo };
  }
  const presetKey =
    typeof params.range === "string" && DATE_PRESETS.some((p) => p.key === params.range)
      ? (params.range as Exclude<DatePresetKey, "custom">)
      : defaultPreset;
  return presetToRange(presetKey);
}

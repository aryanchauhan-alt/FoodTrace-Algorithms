import { differenceInCalendarDays, format, formatDistanceToNowStrict, parseISO } from "date-fns";

const num = new Intl.NumberFormat("en-IN");
const dec = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });

export const fmtInt = (n: number | null | undefined) => (n == null ? "—" : num.format(Math.round(Number(n))));
export const fmtNum = (n: number | null | undefined) => (n == null ? "—" : dec.format(Number(n)));
export const fmtQty = (n: number | null | undefined, unit?: string | null) => (n == null ? "—" : `${dec.format(Number(n))}${unit ? ` ${unit}` : ""}`);
export const fmtMoney = (n: number | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number(n));
export const fmtPct = (n: number | null | undefined, digits = 1) => (n == null ? "—" : `${Number(n).toFixed(digits)}%`);

const toDate = (d: string | Date) => (typeof d === "string" ? parseISO(d) : d);
export const fmtDate = (d: string | Date | null | undefined) => (d ? format(toDate(d), "d MMM yyyy") : "—");
export const fmtDateTime = (d: string | Date | null | undefined) => (d ? format(toDate(d), "d MMM yyyy, HH:mm") : "—");
export const fmtShortDate = (d: string | Date | null | undefined) => (d ? format(toDate(d), "d MMM") : "—");
export const fmtAgo = (d: string | Date | null | undefined) => (d ? `${formatDistanceToNowStrict(toDate(d))} ago` : "—");
export const daysUntil = (d: string | Date) => differenceInCalendarDays(toDate(d), new Date());
export const isoDay = (d: Date) => format(d, "yyyy-MM-dd");

export const humanize = (s: string | null | undefined) =>
  s ? s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "—";

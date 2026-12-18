import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isoDay } from "@/lib/format";
import { isDateFilterActive, isInDateRange, presetToRange, type DateRangeValue } from "@/lib/date-filter";

export const RANGES = { "30d": 30, "90d": 90, "180d": 180, "365d": 365 } as const;
export type RangeKey = keyof typeof RANGES;

/** Every query runs as the signed-in user → results are scoped by RLS. */
export async function getDashboard(filter: DateRangeValue = presetToRange("90d")) {
  const supabase = await createClient();
  const active = isDateFilterActive(filter);
  const today = isoDay(new Date());
  const from = filter.from || "2020-01-01";
  const to = filter.to || today;

  let failedQuery = supabase
    .from("v_failed_quality_tests")
    .select("*")
    .order("tested_at", { ascending: false })
    .limit(40);
  if (active) {
    if (filter.from) failedQuery = failedQuery.gte("tested_at", filter.from);
    if (filter.to) failedQuery = failedQuery.lte("tested_at", `${filter.to}T23:59:59Z`);
  }

  const [production, quality, shipments, warehouses, suppliers, expiring, lowStock, excursions, failed, delayed, recalls, activity] =
    await Promise.all([
      supabase.rpc("dashboard_production_trend", { p_from: from, p_to: to }),
      supabase.rpc("dashboard_quality_trend", { p_from: from, p_to: to }),
      supabase.rpc("dashboard_shipment_trend", { p_from: from, p_to: to }),
      supabase.from("v_warehouse_inventory_summary").select("*").order("warehouse_code"),
      supabase.from("v_supplier_performance").select("supplier_id, supplier_name, score, lots").order("score"),
      supabase.from("v_expiring_inventory").select("*").order("expiry_date").limit(20),
      supabase.from("v_low_stock").select("*"),
      supabase.from("v_temperature_excursions").select("*").order("first_breach_at", { ascending: false }).limit(25),
      failedQuery,
      supabase.from("v_shipment_tracking").select("id, shipment_code, retailer_name, expected_arrival_at, status").eq("status", "delayed"),
      supabase.from("v_recall_summary").select("*").order("opened_at", { ascending: false }).limit(40),
      supabase.rpc("recent_activity", { p_limit: 40 }),
    ]);

  const firstError = [production, quality, shipments, warehouses, suppliers, expiring, lowStock, excursions, failed, delayed, recalls, activity]
    .find((r) => r.error)?.error;

  const weekly = new Map<string, number>();
  const byCategory = new Map<string, number>();
  let batches = 0;
  for (const r of production.data ?? []) {
    weekly.set(r.period, (weekly.get(r.period) ?? 0) + Number(r.units));
    byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + Number(r.units));
    batches += Number(r.batches);
  }

  const filterList = <T,>(items: T[], getDate: (item: T) => string | null | undefined) =>
    active ? items.filter((item) => isInDateRange(getDate(item), filter)) : items;

  return {
    from,
    to,
    range: filter.preset,
    error: firstError?.message,
    productionWeekly: [...weekly].map(([period, units]) => ({ period, units })),
    productionByCategory: [...byCategory].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    batches,
    quality: (quality.data ?? []).map((q) => ({
      period: q.period,
      passed: Number(q.tests) - Number(q.failures),
      failed: Number(q.failures),
      failRate: Number(q.tests) ? Math.round((1000 * Number(q.failures)) / Number(q.tests)) / 10 : 0,
    })),
    shipments: (shipments.data ?? []).map((s) => ({
      period: s.period,
      onTime: Number(s.delivered_on_time),
      late: Number(s.delivered_late),
      inFlight: Number(s.dispatched) - Number(s.delivered_on_time) - Number(s.delivered_late),
      units: Number(s.units),
    })),
    warehouses: warehouses.data ?? [],
    suppliers: suppliers.data ?? [],
    expiring: expiring.data ?? [],
    lowStock: lowStock.data ?? [],
    excursions: filterList(excursions.data ?? [], (e) => e.last_breach_at ?? e.first_breach_at),
    failed: failed.data ?? [],
    delayed: filterList(delayed.data ?? [], (s) => s.expected_arrival_at),
    recalls: filterList(recalls.data ?? [], (r) => r.opened_at),
    activity: filterList(activity.data ?? [], (a) => a.at),
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

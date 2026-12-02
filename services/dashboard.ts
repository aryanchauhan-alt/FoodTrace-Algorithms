import "server-only";
import { subDays } from "date-fns";
import { createClient } from "@/lib/supabase/server";
import { isoDay } from "@/lib/format";

export const RANGES = { "30d": 30, "90d": 90, "180d": 180, "365d": 365 } as const;
export type RangeKey = keyof typeof RANGES;
export const parseRange = (v: unknown): RangeKey => (typeof v === "string" && v in RANGES ? (v as RangeKey) : "90d");

/** Every query runs as the signed-in user → results are scoped by RLS. */
export async function getDashboard(range: RangeKey) {
  const supabase = await createClient();
  const from = isoDay(subDays(new Date(), RANGES[range]));
  const to = isoDay(new Date());

  const [production, quality, shipments, warehouses, suppliers, expiring, lowStock, excursions, failed, delayed, recalls, activity] =
    await Promise.all([
      supabase.rpc("dashboard_production_trend", { p_from: from, p_to: to }),
      supabase.rpc("dashboard_quality_trend", { p_from: from, p_to: to }),
      supabase.rpc("dashboard_shipment_trend", { p_from: from, p_to: to }),
      supabase.from("v_warehouse_inventory_summary").select("*").order("warehouse_code"),
      supabase.from("v_supplier_performance").select("supplier_id, supplier_name, score, lots").order("score"),
      supabase.from("v_expiring_inventory").select("*").order("expiry_date").limit(6),
      supabase.from("v_low_stock").select("*"),
      supabase.from("v_temperature_excursions").select("*").order("first_breach_at", { ascending: false }).limit(5),
      supabase.from("v_failed_quality_tests").select("*").gte("tested_at", from).order("tested_at", { ascending: false }).limit(5),
      supabase.from("v_shipment_tracking").select("id, shipment_code, retailer_name, expected_arrival_at, status").eq("status", "delayed"),
      supabase.from("v_recall_summary").select("*").order("opened_at", { ascending: false }).limit(6),
      supabase.rpc("recent_activity", { p_limit: 14 }),
    ]);

  const firstError = [production, quality, shipments, warehouses, suppliers, expiring, lowStock, excursions, failed, delayed, recalls, activity]
    .find((r) => r.error)?.error;

  // weekly production: total units + per-category totals over the range
  const weekly = new Map<string, number>();
  const byCategory = new Map<string, number>();
  let batches = 0;
  for (const r of production.data ?? []) {
    weekly.set(r.period, (weekly.get(r.period) ?? 0) + Number(r.units));
    byCategory.set(r.category, (byCategory.get(r.category) ?? 0) + Number(r.units));
    batches += Number(r.batches);
  }

  return {
    from, to, range, error: firstError?.message,
    productionWeekly: [...weekly].map(([period, units]) => ({ period, units })),
    productionByCategory: [...byCategory].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value),
    batches,
    quality: (quality.data ?? []).map((q) => ({
      period: q.period, passed: Number(q.tests) - Number(q.failures), failed: Number(q.failures),
      failRate: Number(q.tests) ? Math.round((1000 * Number(q.failures)) / Number(q.tests)) / 10 : 0,
    })),
    shipments: (shipments.data ?? []).map((s) => ({
      period: s.period, onTime: Number(s.delivered_on_time), late: Number(s.delivered_late),
      inFlight: Number(s.dispatched) - Number(s.delivered_on_time) - Number(s.delivered_late), units: Number(s.units),
    })),
    warehouses: warehouses.data ?? [],
    suppliers: suppliers.data ?? [],
    expiring: expiring.data ?? [],
    lowStock: lowStock.data ?? [],
    excursions: excursions.data ?? [],
    failed: failed.data ?? [],
    delayed: delayed.data ?? [],
    recalls: recalls.data ?? [],
    activity: activity.data ?? [],
  };
}
export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

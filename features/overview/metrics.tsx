import { createClient } from "@/lib/supabase/server";
import { StatCard, StatCardSkeleton } from "@/components/data/stat-card";
import { ErrorState } from "@/components/data/error-state";
import { Stagger, StaggerItem } from "@/components/motion/reveal";

/** Live counts from v_dashboard_metrics. The view is security_invoker, so each role sees counts within its RLS scope. */
export async function OverviewMetrics() {
  const supabase = await createClient();
  const { data, error } = await supabase.from("v_dashboard_metrics").select("*").single();
  if (error || !data) return <ErrorState detail={error?.message} />;

  const cards = [
    { label: "Farms", value: data.farms ?? 0 },
    { label: "Active suppliers", value: data.active_suppliers ?? 0 },
    { label: "Ingredient lots", value: data.ingredient_lots ?? 0 },
    { label: "Production batches", value: data.production_batches ?? 0 },
    { label: "Finished lots", value: data.finished_lots ?? 0 },
    { label: "Units in inventory", value: data.units_in_inventory ?? 0 },
    { label: "Shipments on the road", value: data.active_shipments ?? 0 },
    { label: "Quality failures", value: data.quality_failures ?? 0, tone: "warning" as const },
    { label: "Open recalls & investigations", value: data.active_recalls ?? 0, tone: "critical" as const },
  ];
  return (
    <Stagger className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {cards.map((c) => (
        <StaggerItem key={c.label}><StatCard {...c} /></StaggerItem>
      ))}
    </Stagger>
  );
}

export function OverviewMetricsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
      {Array.from({ length: 9 }, (_, i) => <StatCardSkeleton key={i} />)}
    </div>
  );
}

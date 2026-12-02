import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/data/empty-state";
import { ImpactView } from "@/features/recall/impact-view";
import { LotPicker } from "@/features/recall/lot-picker";
import { createClient } from "@/lib/supabase/server";
import { listContaminationCandidates } from "@/services/world";

export const metadata: Metadata = { title: "Recall impact simulator" };

async function Body({ searchParams }: { searchParams: PageProps<"/app/recalls/simulate">["searchParams"] }) {
  const { lot } = await searchParams;
  const candidates = await listContaminationCandidates();
  const lotId = typeof lot === "string" && /^[0-9a-f-]{36}$/i.test(lot) ? lot : candidates[0]?.id;
  if (!lotId) return <EmptyState title="No ingredient lots visible to your role" />;
  const sb = await createClient();
  const [{ data: impact }, { data: info }] = await Promise.all([
    sb.rpc("recall_impact", { p_source_type: "ingredient_lot", p_source_id: lotId }),
    sb.from("ingredient_lot").select("id, lot_code, ingredient:ingredient_id(name), supplier:supplier_id(name), farm:farm_id(name)").eq("id", lotId).maybeSingle(),
  ]);
  if (!impact || !info) return <EmptyState title="Lot not found" />;
  return (
    <div className="grid gap-6">
      <div className="max-w-xl"><LotPicker options={candidates} value={lotId} /></div>
      <ImpactView key={lotId} impact={impact as never}
                  lot={{ id: info.id, code: info.lot_code, ingredient: info.ingredient?.name ?? "", supplier: info.supplier?.name ?? "", farm: info.farm?.name ?? "" }} />
    </div>
  );
}

export default function Page({ searchParams }: PageProps<"/app/recalls/simulate">) {
  return (
    <>
      <PageHeader title="Recall impact simulator" crumbs={[{ label: "Recalls", href: "/app/recalls" }, { label: "Simulator" }]}
                  description="What would a recall of this ingredient lot touch? Computed live by recall_impact() — read-only, nothing is changed." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl border border-border bg-card" />}><Body searchParams={searchParams} /></Suspense>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { EmptyState } from "@/components/data/empty-state";
import { TraceSearch } from "@/features/trace/trace-search";
import { TraceView } from "@/features/trace/trace-view";
import { createClient } from "@/lib/supabase/server";
import { traceFor } from "@/services/trace";

export const metadata: Metadata = { title: "Traceability explorer" };

async function Starters() {
  const sb = await createClient();
  const [{ data: bad }, { data: badFl }, { data: fl }] = await Promise.all([
    sb.from("ingredient_lot").select("id, lot_code, ingredient:ingredient_id(name)").eq("status", "quarantined").limit(2),
    sb.from("finished_lot").select("id, lot_code, status, batch:batch_id(product:product_id(name))").in("status", ["on_hold", "recalled", "quarantined"]).order("packaged_on", { ascending: false }).limit(2),
    sb.from("finished_lot").select("id, lot_code, batch:batch_id(product:product_id(name))").eq("status", "released").order("packaged_on", { ascending: false }).limit(1),
  ]);
  return (
    <div className="rounded-2xl border border-border bg-card p-8">
      <EmptyState title="Trace anything" description="Search above, or compare Forward vs Backward trace from these real records:" />
      <div className="flex flex-wrap justify-center gap-2">
        {(bad ?? []).map((l) => <Link key={l.id} href={`/app/trace?type=ingredient_lot&id=${l.id}`} className="rounded-full border border-critical/40 bg-critical/5 px-3 py-1.5 text-sm text-critical hover:border-critical">⚠ Forward: {l.ingredient?.name} {l.lot_code} →</Link>)}
        {(badFl ?? []).map((l) => <Link key={l.id} href={`/app/trace?type=finished_lot&id=${l.id}`} className="rounded-full border border-critical/40 bg-critical/5 px-3 py-1.5 text-sm text-critical hover:border-critical">⚠ ← Backward: {l.batch?.product?.name} {l.lot_code}</Link>)}
        {(fl ?? []).map((l) => <Link key={l.id} href={`/app/trace?type=finished_lot&id=${l.id}`} className="rounded-full border border-border px-3 py-1.5 text-sm hover:border-primary">✓ ← Backward: {l.batch?.product?.name} {l.lot_code}</Link>)}
      </div>
    </div>
  );
}

async function Result({ searchParams }: { searchParams: PageProps<"/app/trace">["searchParams"] }) {
  const { type, id } = await searchParams;
  if (typeof type !== "string" || typeof id !== "string") return <Starters />;
  const graph = await traceFor(type, id);
  if (!graph) return <EmptyState title="Nothing to trace" description="That record doesn't exist or isn't visible to your role." />;
  return <TraceView graph={graph} />;
}

export default function Page({ searchParams }: PageProps<"/app/trace">) {
  return (
    <>
      <PageHeader title="Traceability explorer" crumbs={[{ label: "Traceability" }]}
                  description="Forward from an ingredient to every shop, or backward from a product to every farm — computed by the trace_forward and trace_backward SQL functions." />
      <div className="mb-6"><Suspense fallback={<div className="h-11 rounded-lg bg-muted" />}><TraceSearch /></Suspense></div>
      <Suspense fallback={<div className="h-[640px] animate-pulse rounded-2xl border border-border bg-card" />}><Result searchParams={searchParams} /></Suspense>
    </>
  );
}

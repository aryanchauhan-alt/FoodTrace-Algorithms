import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell/page-header";
import { RiskLotsExplorer } from "@/features/risk/risk-lots-panel";
import { createClient } from "@/lib/supabase/server";
import { href } from "@/lib/links";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Risk radar" };

type Stats = { trained_on: number; failures: number; base_rate: number; top_decile_rate: number; lift: number; captured_in_top_decile: number };

const pct = (v: number) => (v > 0 && v < 0.01 ? "<1%" : `${Math.round(v * 100)}%`);

async function Body() {
  const sb = await createClient();
  const [{ data: scores }, { data: stats }, { data: suppliers }] = await Promise.all([
    sb.rpc("lot_risk_scores"), sb.rpc("risk_model_stats"), sb.rpc("supplier_risk"),
  ]);
  const s = stats as unknown as Stats | null;
  const lots = [...(scores ?? [])].sort((a, b) => b.p_fail - a.p_fail);
  const sup = [...(suppliers ?? [])].sort((a, b) => b.mean_p_fail - a.mean_p_fail);
  const maxSup = Math.max(0.01, ...sup.map((x) => x.mean_p_fail));
  if (!s || !lots.length) return <p className="text-muted-foreground">No tested ingredient lots are visible to your role yet.</p>;

  return (
    <div className="grid gap-12">
      <section className="grid gap-4 md:grid-cols-3">
        <Tile big={`${s.lift}×`} label="Better than guessing" note={`The 10% of lots the model ranks riskiest fail ${pct(s.top_decile_rate)} of the time, vs ${pct(s.base_rate)} overall.`} glow />
        <Tile big={pct(s.captured_in_top_decile)} label="Failures caught early" note={`Of ${s.failures} failed lots, this share sits in the model's top 10% — test those first.`} />
        <Tile big={String(s.trained_on)} label="Lots it learned from" note="Every ingredient lot with a finished lab test. It retrains on each page load — new tests change it instantly." />
      </section>

      <section className="grid gap-4">
        <h2 className="display text-3xl">How it decides</h2>
        <p className="max-w-3xl text-muted-foreground">
          A naive Bayes classifier written in SQL (<code className="text-foreground">lot_risk_scores()</code>). For each lot it combines four signals —
          the supplier&apos;s history, the ingredient type, whether the delivery was late and whether it was short — and turns them into a
          probability of failing a lab test. Each signal&apos;s weight shows how much it pushed the score up (+) or down (−).
          These figures are measured on the same lots the model learned from, so treat them as a guide, not a guarantee.
        </p>
      </section>

      <RiskLotsExplorer lots={lots} />

      <section className="grid gap-4">
        <div><p className="eyebrow">Suppliers</p><h2 className="display mt-2 text-3xl">Average risk per supplier</h2></div>
        <ul className="grid gap-2">
          {sup.map((x) => (
            <li key={x.supplier_id} className="grid grid-cols-[minmax(0,14rem)_1fr_4rem] items-center gap-3 text-sm">
              <Link href={href.supplier(x.supplier_id)} className="truncate hover:text-primary">{x.supplier}</Link>
              <span className="h-2.5 rounded-full bg-muted">
                <span className={cn("block h-full rounded-full", x.mean_p_fail >= 0.25 ? "bg-critical shadow-[0_0_14px_var(--color-critical)]" : "bg-primary")}
                      style={{ width: `${Math.max(2, (x.mean_p_fail / maxSup) * 100)}%` }} />
              </span>
              <span className="text-right tabular-nums text-muted-foreground">{pct(x.mean_p_fail)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Tile({ big, label, note, glow }: { big: string; label: string; note: string; glow?: boolean }) {
  return (
    <div className={cn("rounded-3xl border border-border bg-card/70 p-6", glow && "glow-box")}>
      <p className="eyebrow">{label}</p>
      <p className={cn("display mt-3 text-6xl", glow && "text-primary glow-text")}>{big}</p>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{note}</p>
    </div>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Risk radar" crumbs={[{ label: "Risk radar" }]}
                  description="Machine learning on your own history: which incoming ingredient lots are most likely to fail a lab test — before the lab says so." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl border border-border bg-card" />}><Body /></Suspense>
    </>
  );
}

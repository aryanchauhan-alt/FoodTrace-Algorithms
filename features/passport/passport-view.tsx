import Link from "next/link";
import { AlertOctagon, BadgeCheck, CalendarClock, Clock, Factory, KeyRound, Leaf, MapPin, ShieldAlert, Sprout, Truck, PackageCheck, FlaskConical } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { buildMerklePassport } from "@/lib/algorithms/crypto-merkle";
import { fmtDate, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Passport } from "@/features/passport/data";

const STATUS = {
  safe: { title: "Verified safe", text: "All quality checks passed and there is no active recall on this lot.", icon: BadgeCheck, cls: "bg-[#285c45] text-white" },
  recalled: { title: "Recalled — do not consume", text: "This lot is part of a food-safety recall. Return it to the store or discard it.", icon: AlertOctagon, cls: "bg-[#c94c45] text-white" },
  under_review: { title: "Under review", text: "This lot is on hold while a quality issue is investigated.", icon: ShieldAlert, cls: "bg-[#d99a38] text-[#2a1c05]" },
  expired: { title: "Past expiry date", text: "This product has passed its expiry date.", icon: Clock, cls: "bg-[#5f655e] text-white" },
} as const;

const STAGE_ICON: Record<string, React.ElementType> = {
  harvest: Sprout, production: Factory, packaged: PackageCheck, quality_checked: FlaskConical, distributed: Truck,
};

export function PassportView({ p }: { p: Passport }) {
  const s = STATUS[p.status];
  const proof = buildMerklePassport([
    { label: "Finished Lot", value: p.lot_code },
    { label: "Product", value: `${p.product_name} (${p.sku})` },
    { label: "Factory", value: `${p.manufactured_at}, ${p.manufactured_city}` },
    { label: "Dates", value: `${p.production_date} -> ${p.expiry_date}` },
    ...p.ingredient_origins.map((o) => ({
      label: `Origin: ${o.ingredient}`,
      value: `${o.district}, ${o.state} (${o.certification})`,
    })),
  ], 128);
  return (
    <div className="min-h-svh bg-background">
      <header className="mx-auto flex max-w-2xl items-center justify-between px-5 py-5">
        <Logo />
        <span className="rounded-full border border-border px-3 py-1 text-[11px] text-muted-foreground">Product passport</span>
      </header>
      <main className="mx-auto max-w-2xl px-5 pb-16">
        <Reveal>
          <div className={cn("flex items-start gap-3 rounded-2xl p-5", s.cls)}>
            <s.icon className="mt-0.5 size-7 shrink-0" aria-hidden="true" />
            <div><p className="font-heading text-2xl">{s.title}</p><p className="mt-1 text-sm opacity-90">{s.text}</p></div>
          </div>
        </Reveal>
        {p.recall && (
          <Reveal delay={0.05}>
            <div className="mt-3 rounded-xl border border-critical/30 bg-critical/5 p-4 text-sm">
              <p className="font-medium text-critical">{p.recall.recall_code} · {humanize(p.recall.severity)} severity</p>
              <p className="mt-1">{p.recall.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">Recall active since {fmtDate(p.recall.since)}</p>
            </div>
          </Reveal>
        )}

        <Reveal delay={0.1}>
          <p className="mt-8 text-xs font-semibold tracking-[0.18em] text-primary uppercase">{humanize(p.category)} · {p.sku}</p>
          <h1 className="mt-2 font-heading text-4xl tracking-tight">{p.product_name}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
        </Reveal>

        <Stagger className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { k: "Made at", v: `${p.manufactured_at}, ${p.manufactured_city}`, icon: Factory },
            { k: "Produced", v: fmtDate(p.production_date), icon: CalendarClock },
            { k: "Best before", v: fmtDate(p.expiry_date), icon: Clock },
            { k: "Quality", v: p.quality_status === "certified" ? "Lab certified" : humanize(p.quality_status), icon: BadgeCheck },
          ].map((f) => (
            <StaggerItem key={f.k} className="rounded-xl border border-border bg-card p-3">
              <f.icon className="size-4 text-primary" aria-hidden="true" />
              <p className="mt-2 text-[11px] text-muted-foreground">{f.k}</p>
              <p className="text-sm font-medium">{f.v}</p>
            </StaggerItem>
          ))}
        </Stagger>

        <section className="mt-8">
          <h2 className="font-heading text-xl">Where the ingredients were grown</h2>
          <Stagger className="mt-3 grid gap-2 sm:grid-cols-2">
            {p.ingredient_origins.map((o) => (
              <StaggerItem key={o.ingredient + o.district} className="flex items-center gap-3 rounded-xl border border-border bg-card p-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-primary"><Leaf className="size-4" aria-hidden="true" /></span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{o.ingredient}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{o.district}, {o.state} · {humanize(o.certification)}</p>
                </div>
              </StaggerItem>
            ))}
          </Stagger>
          {p.allergens.length > 0 && (
            <p className="mt-3 rounded-lg bg-warning/12 px-3 py-2 text-sm"><b>Contains:</b> {p.allergens.join(", ")}</p>
          )}
        </section>

        <section className="mt-8">
          <h2 className="font-heading text-xl">Its journey</h2>
          <ol className="relative mt-4 ml-3 border-l-2 border-border">
            {p.timeline.filter((t) => t.date).map((t, i) => {
              const Icon = STAGE_ICON[t.stage] ?? Clock;
              return (
                <Reveal key={t.stage} delay={0.08 * i}>
                  <li className="mb-5 ml-6">
                    <span className="absolute -left-[15px] grid size-7 place-items-center rounded-full bg-forest text-ivory"><Icon className="size-3.5" aria-hidden="true" /></span>
                    <p className="text-sm font-medium">{humanize(t.stage)}</p>
                    <p className="text-xs text-muted-foreground">{fmtDate(t.date)}</p>
                  </li>
                </Reveal>
              );
            })}
          </ol>
        </section>

        <section className="mt-8 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-heading text-base text-primary">
              <KeyRound className="size-4" aria-hidden="true" /> Cryptographic Merkle + RSA-CRT Proof
            </h2>
            <span className="rounded-full bg-primary/15 px-2.5 py-0.5 font-mono text-[11px] font-medium text-primary">
              {proof.verified ? "RSA-CRT Verified" : "Invalid"} · {proof.leaves.length} claims
            </span>
          </div>
          <dl className="mt-3 grid gap-1.5 font-mono text-[11px] text-muted-foreground">
            <div className="flex justify-between gap-3"><dt>Merkle Root (SHA-256)</dt><dd className="truncate text-foreground">{proof.root}</dd></div>
            <div className="flex justify-between gap-3"><dt>RSA-CRT Signature</dt><dd className="truncate text-foreground">0x{proof.signatureHex}</dd></div>
            <div className="flex justify-between gap-3"><dt>Inclusion Proof Depth</dt><dd className="text-foreground">{proof.sampleProof.steps.length} hashes · O(log n)</dd></div>
          </dl>
        </section>

        <p className="mt-6 rounded-xl bg-muted/60 p-4 text-xs leading-relaxed text-muted-foreground">
          Lot <span className="font-mono">{p.lot_code}</span>. This passport is generated live from FoodTrace&rsquo;s database through a
          restricted public function: it shows origin districts and safety status only — never supplier prices, stock levels or customer data.
        </p>
        <p className="mt-4 text-center text-xs"><Link href="/" className="text-primary hover:underline">About FoodTrace</Link></p>
      </main>
    </div>
  );
}

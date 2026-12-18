"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Box, Factory, ShieldAlert, Store, Truck, Warehouse } from "lucide-react";
import { AnimatedNumber } from "@/components/data/animated-number";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { fmtDate, fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";

type Impact = {
  batches: { id: string; batch_code: string; product_name: string; factory_name: string }[];
  finished_lots: { id: string; lot_code: string; product_name: string; units_affected: number; status: string; expiry_date: string }[];
  inventory: { inventory_id: string; lot_code: string; warehouse_name: string; city: string; quantity_on_hand: number; status: string }[];
  shipments: { shipment_id: string; shipment_code: string; status: string; dispatched_at: string | null; lot_code: string; quantity_units: number; retailer_name: string }[];
  retailers: { id: string; name: string; city: string }[];
  totals: Record<string, number>;
};

const WAVES = [
  { key: "batches", label: "Production batches", icon: Factory },
  { key: "finished_lots", label: "Finished lots", icon: Box },
  { key: "warehouses", label: "Warehouses holding stock", icon: Warehouse },
  { key: "shipments", label: "Trucks already dispatched", icon: Truck },
  { key: "retailers", label: "Shops that received it", icon: Store },
] as const;

export function ImpactView({ impact, lot }: { impact: Impact; lot: { code: string; ingredient: string; supplier: string; farm: string; id: string } }) {
  const reduce = useReducedMotion();
  const [wave, setWave] = useState(reduce ? WAVES.length : 0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setWave((w) => (w >= WAVES.length ? (clearInterval(t), w) : w + 1)), 700);
    return () => clearInterval(t);
  }, [impact, reduce]);
  const t = impact.totals;
  return (
    <div className="grid gap-6">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-forest p-6 text-ivory">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-sage uppercase"><ShieldAlert className="size-4" />Impact if this lot were contaminated</p>
            <p className="mt-2 font-heading text-3xl">{lot.ingredient} · <span className="font-mono text-2xl">{lot.code}</span></p>
            <p className="mt-1 text-sm text-sage">Grown at {lot.farm} · supplied by {lot.supplier}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-sage">Units to recall</p>
            <p className="font-heading text-5xl tabular-nums"><AnimatedNumber value={t.units_affected ?? 0} /></p>
          </div>
        </div>
        <div className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-ivory/15 sm:grid-cols-5">
          {WAVES.map((w, i) => (
            <div key={w.key} className={cn("bg-forest p-4 transition-colors duration-500", i < wave && "bg-[#7a2e29]")}>
              <w.icon className={cn("size-4 transition-colors", i < wave ? "text-white" : "text-sage")} />
              <p className="mt-2 text-[11px] text-sage">{w.label}</p>
              <p className="font-heading text-3xl tabular-nums">{i < wave ? <AnimatedNumber value={t[w.key] ?? 0} /> : "·"}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          <span className="text-sage">{fmtInt(t.units_in_warehouses)} units can still be stopped in warehouses · {fmtInt(t.units_shipped)} units already shipped</span>
          <Link href={`/app/supply-chain-3d`} className="font-medium text-ivory underline-offset-4 hover:underline">See it spread in 3D →</Link>
          <Link href={`/app/trace?type=ingredient_lot&id=${lot.id}`} className="font-medium text-ivory underline-offset-4 hover:underline">Open trace graph →</Link>
          <Link href={`/app/algorithms`} className="font-medium text-ivory underline-offset-4 hover:underline">Min-Cut &amp; flow optimization →</Link>
        </div>
      </motion.div>

      <AnimatePresence>
        {wave >= WAVES.length && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid gap-6 lg:grid-cols-2">
            <ListCard title="Stock to quarantine now" empty="No affected stock left in warehouses">
              {impact.inventory.map((i) => (
                <li key={i.inventory_id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><Code>{i.lot_code}</Code> · {i.warehouse_name}</span>
                  <span className="flex items-center gap-2"><span className="tabular-nums">{fmtInt(i.quantity_on_hand)}</span><StatusBadge status={i.status} /></span>
                </li>
              ))}
            </ListCard>
            <ListCard title="Shops to notify" empty="Nothing reached shops yet">
              {impact.retailers.map((r) => {
                const units = impact.shipments.filter((s) => s.retailer_name === r.name).reduce((a, s) => a + s.quantity_units, 0);
                return (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span>{r.name} <span className="text-muted-foreground">· {r.city}</span></span><span className="tabular-nums">{fmtInt(units)} units</span>
                  </li>
                );
              })}
            </ListCard>
            <ListCard title="Affected finished lots" empty="—">
              {impact.finished_lots.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><Link href={`/app/finished-lots/${l.id}`} className="hover:underline"><Code>{l.lot_code}</Code></Link> · {l.product_name}</span>
                  <span className="flex items-center gap-2 text-muted-foreground">exp {fmtDate(l.expiry_date)}<StatusBadge status={l.status} /></span>
                </li>
              ))}
            </ListCard>
            <ListCard title="Trucks carrying it" empty="Not shipped">
              {impact.shipments.map((s) => (
                <li key={s.shipment_id + s.lot_code} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><Link href={`/app/shipments/${s.shipment_id}`} className="hover:underline"><Code>{s.shipment_code}</Code></Link> → {s.retailer_name}</span>
                  <span className="flex items-center gap-2"><span className="tabular-nums">{fmtInt(s.quantity_units)}</span><StatusBadge status={s.status} /></span>
                </li>
              ))}
            </ListCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ListCard({ title, empty, children }: { title: string; empty: string; children: React.ReactNode[] }) {
  return (
    <section className="rounded-xl border border-border bg-card">
      <h3 className="border-b border-border px-5 py-3 text-sm font-semibold">{title} <span className="font-normal text-muted-foreground">({children.length})</span></h3>
      {children.length ? <ul className="max-h-80 divide-y divide-border overflow-y-auto px-5">{children}</ul> : <p className="px-5 py-6 text-sm text-muted-foreground">{empty}</p>}
    </section>
  );
}

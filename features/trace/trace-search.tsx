"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Loader2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { runTraceSearch } from "@/features/trace/actions";

const KIND: Record<string, string> = { ingredient_lot: "Ingredient lot", finished_lot: "Finished lot", production_batch: "Batch", shipment: "Shipment" };

export function TraceSearch({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  const [results, setResults] = useState<{ kind: string; id: string; code: string; label: string }[]>([]);
  const [pending, start] = useTransition();
  const shown = q.trim().length >= 2 ? results : [];
  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(() => start(async () => setResults(await runTraceSearch(q))), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="relative">
      <label htmlFor="trace-q" className="sr-only">Search lots, batches, products, suppliers or shipments</label>
      <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <Input id="trace-q" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off"
             placeholder="Search a lot code, batch, product, supplier or shipment — e.g. IL-2026-0144, Turmeric, SH-2026" className="h-11 bg-card pl-9" />
      {pending && <Loader2 className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      <AnimatePresence>
        {shown.length > 0 && (
          <motion.ul initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                     className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-xl">
            {shown.map((r) => (
              <li key={r.kind + r.id}>
                <button onClick={() => { setResults([]); setQ(r.code); router.push(`/app/trace?type=${r.kind}&id=${r.id}`); }}
                        className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted">
                  <span><span className="font-mono text-xs">{r.code}</span> <span className="text-muted-foreground">· {r.label}</span></span>
                  <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[11px] text-secondary-foreground">{KIND[r.kind] ?? r.kind}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

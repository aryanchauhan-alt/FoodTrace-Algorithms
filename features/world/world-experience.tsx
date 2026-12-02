"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Biohazard, Compass, Loader2, MapPin, Pause, Play, RotateCcw, Route, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { selectClass } from "@/components/forms/form-dialog";
import { AnimatedNumber } from "@/components/data/animated-number";
import { loadContamination, loadNodeDetail } from "@/features/world/actions";
import { layoutNodes, PALETTE } from "@/features/world/layout";
import { KIND_LABEL, type Contamination, type Network, type NodeKind } from "@/features/world/types";
import type { Journey, NodeDetail } from "@/services/world";
import { useWebGL } from "@/features/world/use-webgl";
import { cn } from "@/lib/utils";

const Scene = dynamic(() => import("@/features/world/scene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

function SceneLoading() {
  return (
    <div className="grid h-full place-items-center bg-[#eef1e6]">
      <div className="flex items-center gap-3 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Building the supply-chain world…</div>
    </div>
  );
}


type Mode = "explore" | "journey" | "contamination";
type Candidate = { id: string; code: string; status: string; ingredient: string; supplier: string };

export function WorldExperience({ network, journey, candidates }: { network: Network; journey: Journey | null; candidates: Candidate[] }) {
  const reduce = useReducedMotion() ?? false;
  const webgl = useWebGL();
  const placed = useMemo(() => layoutNodes(network.nodes), [network.nodes]);
  const byId = useMemo(() => new Map(placed.map((p) => [p.id, p])), [placed]);

  const [mode, setMode] = useState<Mode>("explore");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<NodeDetail | null>(null);
  const [loadingDetail, startDetail] = useTransition();
  const [focus, setFocus] = useState<{ x: number; z: number; zoom: "near" | "overview" } | null>(null);

  // ---------------- explore
  const select = (id: string | null) => {
    setSelected(id);
    if (!id) { setDetail(null); return; }
    const p = byId.get(id);
    if (p) setFocus({ x: p.x, z: p.z, zoom: "near" });
    startDetail(async () => setDetail(await loadNodeDetail(p?.kind ?? "", id)));
  };

  // ---------------- journey
  const [progress, setProgress] = useState(0);
  const [playing, setPlaying] = useState(false);
  const raf = useRef<number | null>(null);
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      setProgress((p) => { const n = p + dt / 16; if (n >= 1) { setPlaying(false); return 1; } return n; });
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); };
  }, [playing]);
  const steps = useMemo(() => journey?.steps ?? [], [journey]);
  const activeStep = Math.min(steps.length - 1, Math.floor(progress * steps.length));
  // in journey mode the camera follows the active step (derived, not stored)
  const journeyFocus = useMemo(() => {
    const p = steps.length ? byId.get(steps[Math.max(0, activeStep)]?.id) : undefined;
    return p ? { x: p.x, z: p.z, zoom: "near" as const } : null;
  }, [steps, activeStep, byId]);
  const sceneFocus = mode === "journey" && progress > 0 && journeyFocus ? journeyFocus : focus;

  // ---------------- contamination
  const [lotId, setLotId] = useState(candidates[0]?.id ?? "");
  const [contam, setContam] = useState<Contamination | null>(null);
  const [wave, setWave] = useState(-1);
  const [running, startRun] = useTransition();
  const runSpread = () => startRun(async () => {
    setWave(-1);
    const c = await loadContamination(lotId);
    setContam(c);
    setFocus({ x: 4, z: 0, zoom: "overview" });
    if (!c) return;
    for (let i = 0; i < c.waves.length; i++) {
      await new Promise((r) => setTimeout(r, reduce ? 0 : 1100));
      setWave(i);
    }
  });
  const infected = useMemo(() => new Set(contam ? contam.waves.slice(0, wave + 1).flat() : []), [contam, wave]);
  const infectedFlows = useMemo(() => new Set(
    (contam?.flows ?? []).filter((f) => infected.has(f.from) && infected.has(f.to)).map((f) => `${f.from}>${f.to}`)), [contam, infected]);
  const done = contam && wave >= contam.waves.length - 1;

  const switchMode = (m: Mode) => {
    setMode(m); setSelected(null); setDetail(null); setPlaying(false);
    if (m !== "contamination") { setContam(null); setWave(-1); }
    if (m === "journey") setProgress(0);
    setFocus({ x: 4, z: 0, zoom: "overview" });
  };

  return (
    <div className="relative h-[calc(100svh-9.5rem)] min-h-[560px] overflow-hidden rounded-2xl border border-border bg-[#eef1e6] lg:h-[calc(100svh-8rem)]">
      {webgl === false ? (
        <Fallback2D network={network} infected={infected} onSelect={select} selected={selected} />
      ) : webgl ? (
        <Scene network={network} selectedId={selected} onSelect={mode === "explore" ? select : undefined}
               infected={infected} infectedFlows={infectedFlows} focus={sceneFocus} reducedMotion={reduce}
               journey={mode === "journey" && steps.length ? { path: steps.map((s) => s.id), progress } : null} />
      ) : <SceneLoading />}

      {/* mode switcher */}
      <div className="absolute top-4 left-4 flex flex-wrap gap-2">
        <div className="flex rounded-xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
          {([["explore", Compass, "Explore"], ["journey", Route, "Product journey"], ["contamination", Biohazard, "Contamination"]] as const).map(([m, Icon, label]) => (
            <button key={m} onClick={() => switchMode(m)} aria-pressed={mode === m}
                    className={cn("relative flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                      mode === m ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
              {mode === m && <motion.span layoutId="world-mode" className={cn("absolute inset-0 rounded-lg", m === "contamination" ? "bg-critical" : "bg-primary")} transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <Icon className="relative size-3.5" aria-hidden="true" /><span className="relative">{label}</span>
            </button>
          ))}
        </div>
        <Button variant="outline" size="sm" className="bg-card/95" onClick={() => { setSelected(null); setDetail(null); setFocus({ x: 4, z: 0, zoom: "overview" }); }}>
          <RotateCcw data-icon="inline-start" />Overview
        </Button>
      </div>

      {/* stage legend */}
      <div className={cn("absolute bottom-4 left-4 hidden rounded-xl border border-border bg-card/95 px-3 py-2 text-[11px] shadow-sm backdrop-blur", mode === "explore" && !selected && "sm:block", mode !== "explore" && "xl:block")}>
        <p className="mb-1 font-medium text-foreground">Live routes from the database</p>
        <div className="flex gap-3 text-muted-foreground">
          {(["harvest", "supply", "storage", "distribution"] as const).map((s) => (
            <span key={s} className="flex items-center gap-1"><span className="h-1.5 w-4 rounded-full" style={{ background: PALETTE.stage[s] }} />{s}</span>
          ))}
        </div>
        <p className="mt-1 text-muted-foreground">{network.nodes.length} places · {network.flows.length} real flows · drag to rotate, scroll to zoom</p>
      </div>

      {/* explore panel */}
      <AnimatePresence>
        {mode === "explore" && selected && (
          <motion.aside initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.3 }}
                        className="absolute right-3 bottom-3 left-3 max-h-[48%] overflow-y-auto rounded-2xl border border-border bg-card/97 p-5 shadow-xl backdrop-blur sm:top-4 sm:right-4 sm:bottom-4 sm:left-auto sm:max-h-none sm:w-[360px]">
            <button onClick={() => select(null)} className="absolute top-3 right-3 rounded-md p-1 text-muted-foreground hover:bg-muted" aria-label="Close"><X className="size-4" /></button>
            {loadingDetail || !detail ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Loading live data…</div>
            ) : (
              <>
                <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">{KIND_LABEL[detail.kind]}</p>
                <h2 className="mt-1 font-heading text-2xl leading-tight">{detail.title}</h2>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3" />{detail.subtitle}</p>
                <dl className="mt-4 grid grid-cols-2 gap-2">
                  {detail.stats.map((s) => (
                    <div key={s.label} className="rounded-lg bg-muted/60 px-3 py-2"><dt className="text-[11px] text-muted-foreground">{s.label}</dt><dd className="font-heading text-lg">{s.value}</dd></div>
                  ))}
                </dl>
                <h3 className="mt-5 mb-2 text-xs font-medium text-muted-foreground">{detail.list.title}</h3>
                <ul className="grid gap-1.5">
                  {detail.list.items.map((it, i) => (
                    <li key={i}>{it.href ? (
                      <Link href={it.href} className="block rounded-lg border border-border px-3 py-2 text-sm hover:border-primary"><span className="font-medium">{it.label}</span><span className="block text-xs text-muted-foreground">{it.sub}</span></Link>
                    ) : (
                      <div className="flex justify-between rounded-lg border border-border px-3 py-2 text-sm"><span>{it.label}</span><span className="tabular-nums text-muted-foreground">{it.sub}</span></div>
                    )}</li>
                  ))}
                </ul>
                <Link href={detail.href} className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">Open full record <ArrowUpRight className="size-3.5" /></Link>
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>
      {mode === "explore" && !selected && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute top-16 left-4 rounded-lg bg-card/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm">
          Click any farm, depot, factory, warehouse or shop to see its live records.
        </motion.p>
      )}

      {/* journey panel */}
      {mode === "journey" && (
        <div className="absolute right-3 bottom-3 left-3 max-h-[52%] overflow-y-auto rounded-2xl border border-border bg-card/97 p-4 shadow-xl backdrop-blur sm:right-4 sm:bottom-4 sm:left-auto sm:max-h-none sm:w-[520px]">
          {steps.length ? (
            <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">Real journey from the database</p>
                  <p className="font-heading text-lg">{journey?.product}: farm to fork</p>
                </div>
                <Button size="sm" onClick={() => { if (progress >= 1) setProgress(0); setPlaying((p) => !p); }}>
                  {playing ? <Pause data-icon="inline-start" /> : <Play data-icon="inline-start" />}{playing ? "Pause" : progress >= 1 ? "Replay" : "Play"}
                </Button>
              </div>
              <input type="range" min={0} max={1000} value={Math.round(progress * 1000)} aria-label="Journey progress"
                     onChange={(e) => { setPlaying(false); setProgress(Number(e.target.value) / 1000); }} className="mt-3 w-full accent-[var(--primary)]" />
              <ol className="mt-2 grid grid-cols-5 gap-1.5">
                {steps.map((s, i) => (
                  <li key={i} className={cn("rounded-lg border px-2 py-1.5 text-[11px] transition-colors",
                    i === activeStep ? "border-primary bg-primary text-primary-foreground" : i < activeStep ? "border-primary/40 bg-secondary" : "border-border text-muted-foreground")}>
                    <span className="block font-medium">{s.label}</span>
                    <span className="block truncate font-mono opacity-80">{s.code}</span>
                  </li>
                ))}
              </ol>
              {progress >= 1 && <p className="mt-2 text-xs text-muted-foreground">…and on to the consumer. Every hop above is a real row linked by foreign keys.</p>}
            </>
          ) : <p className="text-sm text-muted-foreground">No delivered journey is visible to your role.</p>}
        </div>
      )}

      {/* contamination panel */}
      {mode === "contamination" && (
        <div className="absolute right-3 bottom-3 left-3 max-h-[52%] overflow-y-auto rounded-2xl border border-critical/30 bg-card/97 p-4 shadow-xl backdrop-blur sm:right-4 sm:bottom-4 sm:left-auto sm:max-h-none sm:w-[560px]">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-critical uppercase">Contamination spread simulator · read-only</p>
          <div className="mt-2 flex flex-col gap-2 sm:flex-row">
            <select className={cn(selectClass, "flex-1")} value={lotId} onChange={(e) => { setLotId(e.target.value); setContam(null); setWave(-1); }} aria-label="Contaminated ingredient lot">
              {candidates.map((c) => <option key={c.id} value={c.id}>{c.status === "quarantined" ? "⚠ " : ""}{c.code} · {c.ingredient} · {c.supplier}</option>)}
            </select>
            <Button variant="destructive" className="bg-critical text-white hover:bg-critical/90" onClick={runSpread} disabled={running || !lotId}>
              {running ? <Loader2 className="animate-spin" /> : <Biohazard data-icon="inline-start" />}Simulate spread
            </Button>
          </div>
          {contam && (
            <>
              <ol className="mt-3 flex flex-wrap gap-1.5 text-[11px]">
                {["Farm", "Supplier", "Factories", "Warehouses", "Shops"].map((label, i) => (
                  <li key={label} className={cn("rounded-full border px-2.5 py-1 transition-colors",
                    i <= wave ? "border-critical bg-critical text-white" : "border-border text-muted-foreground")}>
                    {label}{i <= wave && contam.waves[i] ? ` · ${contam.waves[i].length}` : ""}
                  </li>
                ))}
              </ol>
              <AnimatePresence>
                {done && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-3 grid grid-cols-4 gap-2">
                    {[["Batches", contam.totals.batches], ["Finished lots", contam.totals.finished_lots], ["Shipments", contam.totals.shipments], ["Shops", contam.totals.retailers],
                      ["Units affected", contam.totals.units_affected], ["Still in warehouses", contam.totals.units_in_warehouses], ["Units shipped", contam.totals.units_shipped], ["Warehouses", contam.totals.warehouses]]
                      .map(([l, v]) => (
                        <div key={String(l)} className="rounded-lg bg-critical/8 px-2.5 py-2">
                          <p className="text-[10px] text-muted-foreground">{l}</p>
                          <p className="font-heading text-lg text-critical tabular-nums"><AnimatedNumber value={Number(v)} /></p>
                        </div>
                      ))}
                  </motion.div>
                )}
              </AnimatePresence>
              {done && (
                <div className="mt-3 flex flex-wrap gap-3 text-xs">
                  <Link href={`/app/trace?type=ingredient_lot&id=${contam.lot.id}`} className="font-medium text-primary hover:underline">Open the trace graph →</Link>
                  <Link href={`/app/recalls/simulate?lot=${contam.lot.id}`} className="font-medium text-primary hover:underline">Open recall impact →</Link>
                  <span className="text-muted-foreground">Computed by recall_impact() — no data was changed.</span>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <span className="sr-only" aria-live="polite">{done ? `Contamination reached ${contam?.totals.retailers} shops` : ""}</span>
    </div>
  );
}

/* 2D fallback for devices without WebGL: the same network as columns. */
function Fallback2D({ network, infected, onSelect, selected }: { network: Network; infected: Set<string>; selected: string | null; onSelect: (id: string) => void }) {
  const cols: NodeKind[] = ["farm", "supplier", "factory", "warehouse", "retailer"];
  return (
    <div className="grid h-full grid-cols-5 gap-3 overflow-auto p-6 pt-20">
      {cols.map((k) => (
        <div key={k}>
          <p className="mb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{KIND_LABEL[k]}s</p>
          <ul className="grid gap-1.5">
            {network.nodes.filter((n) => n.kind === k).map((n) => (
              <li key={n.id}><button onClick={() => onSelect(n.id)} className={cn("w-full rounded-lg border px-2 py-1.5 text-left text-xs",
                infected.has(n.id) ? "border-critical bg-critical/10 text-critical" : selected === n.id ? "border-primary bg-secondary" : "border-border bg-card")}>{n.name}</button></li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

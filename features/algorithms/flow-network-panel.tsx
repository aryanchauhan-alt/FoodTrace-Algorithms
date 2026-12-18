"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { AlertTriangle, Ban, GitCommitHorizontal, Pause, Play, RotateCcw, Route, SkipBack, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartTooltip, axisProps } from "@/components/charts/chart-kit";
import {
  runEdmondsKarp, runJohnsonWithHeapBenchmark, runMinCostMaxFlow,
  type FlowEdgeInput, type FlowNodeInput, type FlowNodeKind,
} from "@/lib/algorithms/graph-flow";
import { fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";

const KIND_COL: Record<FlowNodeKind, number> = {
  source: 0, farm: 1, supplier: 2, factory: 3, warehouse: 4, retailer: 5, sink: 6,
};

const KIND_COLOR: Record<FlowNodeKind, string> = {
  source: "#c6f432",
  farm: "#48a673",
  supplier: "#bf8226",
  factory: "#2ef0a0",
  warehouse: "#5a8bcc",
  retailer: "#9a74c4",
  sink: "#c6f432",
};

type FlowNodeData = {
  code: string;
  name: string;
  kind: FlowNodeKind;
  blocked: boolean;
  onSourceSide: boolean;
  onActivePath: boolean;
  potential?: number;
};

function NetworkNode({ data }: NodeProps<Node<FlowNodeData>>) {
  const accent = data.blocked ? "#ff6b5e" : KIND_COLOR[data.kind];
  return (
    <div
      className={cn(
        "w-[164px] rounded-xl border bg-card/95 px-3 py-2 text-xs shadow-sm transition-all",
        data.blocked
          ? "border-critical/80 bg-critical/10 opacity-75"
          : data.onActivePath
            ? "border-primary ring-2 ring-primary/50 shadow-[0_0_24px_-6px_var(--glow)]"
            : data.onSourceSide
              ? "border-emerald-400/50"
              : "border-border",
      )}
    >
      <Handle type="target" position={Position.Left} className="!size-2 !border-0 !bg-border" />
      <div className="flex items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
          <span className="size-2 rounded-full" style={{ background: accent }} />
          {data.kind}
        </span>
        {data.potential !== undefined && data.kind !== "source" && data.kind !== "sink" && (
          <span className="font-mono text-[10px] text-muted-foreground">h={data.potential}</span>
        )}
      </div>
      <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-foreground">{data.code}</p>
      <p className="truncate text-[11px] text-muted-foreground">{data.name}</p>
      {data.blocked && (
        <span className="mt-1 inline-flex items-center gap-1 rounded bg-critical/20 px-1.5 py-0.5 text-[10px] font-medium text-critical">
          <Ban className="size-2.5" /> Quarantined
        </span>
      )}
      <Handle type="source" position={Position.Right} className="!size-2 !border-0 !bg-border" />
    </div>
  );
}

const nodeTypes = { flowNode: NetworkNode };

export function FlowNetworkPanel({
  flowNodes,
  flowEdges,
}: {
  flowNodes: FlowNodeInput[];
  flowEdges: FlowEdgeInput[];
}) {
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [stepIdx, setStepIdx] = useState<number>(-1); // -1 = show final saturated max-flow & min-cut
  const [playing, setPlaying] = useState(false);
  const [demandUnits, setDemandUnits] = useState(4000);

  const blockedSet = useMemo(() => new Set(blockedIds), [blockedIds]);

  const maxFlow = useMemo(
    () => runEdmondsKarp(flowNodes, flowEdges, "__SOURCE__", "__SINK__", blockedSet),
    [flowNodes, flowEdges, blockedSet],
  );

  const johnson = useMemo(
    () => runJohnsonWithHeapBenchmark(flowNodes, flowEdges, blockedSet),
    [flowNodes, flowEdges, blockedSet],
  );

  const mcmf = useMemo(
    () => runMinCostMaxFlow(flowNodes, flowEdges, "__SOURCE__", "__SINK__", demandUnits, blockedSet),
    [flowNodes, flowEdges, demandUnits, blockedSet],
  );

  const totalSteps = maxFlow.steps.length;
  const activeStep = stepIdx >= 0 && stepIdx < totalSteps ? maxFlow.steps[stepIdx] : null;

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setStepIdx((prev) => {
        const next = prev + 1;
        if (next >= totalSteps) {
          setPlaying(false);
          return -1;
        }
        return next;
      });
    }, 900);
    return () => clearInterval(t);
  }, [playing, totalSteps]);

  const toggleBlock = (id: string) => {
    if (id === "__SOURCE__" || id === "__SINK__") return;
    setPlaying(false);
    setStepIdx(-1);
    setBlockedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const { rfNodes, rfEdges } = useMemo(() => {
    // Pick a clean readable subset if very dense while preserving all connected layers
    const cols = new Map<number, FlowNodeInput[]>();
    for (const n of flowNodes) {
      const c = KIND_COL[n.kind];
      cols.set(c, [...(cols.get(c) ?? []), n]);
    }
    const activePathNodes = new Set(activeStep?.path ?? []);
    const sSide = new Set(maxFlow.sourceSideNodes);
    const minCutKeys = new Set(maxFlow.minCutEdges.map((e) => `${e.from}>${e.to}`));
    const curEdgeFlows = activeStep ? activeStep.edgeFlows : maxFlow.finalEdgeFlows;

    const activePathEdges = new Set<string>();
    if (activeStep) {
      for (let i = 0; i < activeStep.path.length - 1; i++) {
        activePathEdges.add(`${activeStep.path[i]}>${activeStep.path[i + 1]}`);
      }
    }

    const rfNodes: Node<FlowNodeData>[] = [];
    for (const [col, list] of [...cols.entries()].sort((a, b) => a[0] - b[0])) {
      list.forEach((n, idx) => {
        const y = (idx - (list.length - 1) / 2) * 96;
        rfNodes.push({
          id: n.id,
          type: "flowNode",
          position: { x: col * 245, y },
          data: {
            code: n.code,
            name: n.name,
            kind: n.kind,
            blocked: blockedSet.has(n.id),
            onSourceSide: stepIdx === -1 && sSide.has(n.id),
            onActivePath: activePathNodes.has(n.id),
            potential: johnson.potentials[n.id],
          },
        });
      });
    }

    const rfEdges: Edge[] = flowEdges
      .filter((e) => !blockedSet.has(e.from) && !blockedSet.has(e.to))
      .map((e, idx) => {
        const key = `${e.from}>${e.to}`;
        const f = curEdgeFlows[key] ?? 0;
        const isCut = stepIdx === -1 && minCutKeys.has(key);
        const isPath = activePathEdges.has(key);
        const stroke = isCut ? "#ff6b5e" : isPath ? "#c6f432" : f > 0 ? "#2ef0a0" : "#2e3d35";
        return {
          id: `${key}:${idx}`,
          source: e.from,
          target: e.to,
          animated: isPath || isCut,
          label: f > 0 || isCut ? `${fmtInt(f)}/${fmtInt(e.capacity)}` : undefined,
          style: {
            stroke,
            strokeWidth: isCut || isPath ? 2.6 : f > 0 ? 1.8 : 1,
            opacity: isCut || isPath || f > 0 ? 1 : 0.4,
          },
          labelStyle: { fontSize: 10, fill: isCut ? "#ff6b5e" : "#eef3ea", fontFamily: "var(--font-geist-mono)" },
          labelBgStyle: { fill: "#0d1411", fillOpacity: 0.9 },
          markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
        };
      });

    return { rfNodes, rfEdges };
  }, [flowNodes, flowEdges, blockedSet, activeStep, maxFlow, stepIdx, johnson.potentials]);

  const heapChartData = [
    {
      metric: "Comparisons",
      "Fibonacci Heap": johnson.fibonacciStats.comparisons,
      "Binary Heap": johnson.binaryStats.comparisons,
    },
    {
      metric: "Structural Ops",
      "Fibonacci Heap": johnson.fibonacciStats.structuralOps,
      "Binary Heap": johnson.binaryStats.structuralOps,
    },
  ];

  const potentialTrace = johnson.fibonacciStats.amortizedTrace.slice(0, 60).map((t, idx) => ({
    step: idx + 1,
    potential: t.potential,
    actual: t.actual,
    amortized: t.amortized,
  }));

  return (
    <div className="grid gap-6">
      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile label="Max Supply Flow" value={`${fmtInt(maxFlow.maxFlow)} units`} sub={`Computed in ${maxFlow.elapsedMs} ms · ${maxFlow.steps.length} paths`} accent="text-primary" />
        <MetricTile label="Min-Cut Bottleneck" value={`${fmtInt(maxFlow.minCutValue)} units`} sub={`${maxFlow.minCutEdges.length} saturated cut edges (Max-Flow = Min-Cut)`} accent="text-critical" />
        <MetricTile label="Johnson's Safe Path" value={johnson.shortestPathExample ? `Cost ${johnson.shortestPathExample.cost}` : "No path"} sub={`${johnson.bellmanFordPasses} Bellman-Ford passes · ${johnson.allPairsReachableCount} pairs`} accent="text-success" />
        <MetricTile label="Fibonacci Heap Φ(H)" value={`${johnson.fibonacciStats.comparisons} cmp`} sub={`vs ${johnson.binaryStats.comparisons} Binary Heap (${johnson.fibonacciStats.cascadingCuts} cascading cuts)`} accent="text-warning" />
      </div>

      {/* Interactive Graph Visualizer */}
      <section className="rounded-2xl border border-border bg-card/80 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow">Edmonds-Karp Max-Flow & Min-Cut Visualizer</p>
            <h2 className="mt-1 font-heading text-xl">
              {activeStep
                ? `Step ${activeStep.step}/${totalSteps}: Augmenting +${fmtInt(activeStep.bottleneck)} units (Total ${fmtInt(activeStep.cumulativeFlow)})`
                : `Saturated Network · ${maxFlow.minCutEdges.length} Min-Cut Bottlenecks Highlighted in Red`}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Click any Farm, Supplier, Factory, Warehouse, or Retailer node in the graph to quarantine it and watch Max-Flow, Min-Cut, and Min-Cost re-routing recompute live.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => { setPlaying(false); setStepIdx(0); }} disabled={totalSteps === 0}>
              <SkipBack className="size-3.5" /> Step 1
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setPlaying(false); setStepIdx((s) => Math.max(0, s <= 0 ? 0 : s - 1)); }} disabled={totalSteps === 0}>
              Prev
            </Button>
            <Button size="sm" onClick={() => { if (stepIdx === -1) setStepIdx(0); setPlaying((p) => !p); }} disabled={totalSteps === 0}>
              {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />} {playing ? "Pause" : "Animate Paths"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => { setPlaying(false); setStepIdx((s) => (s + 1 >= totalSteps ? -1 : s + 1)); }} disabled={totalSteps === 0}>
              Next <SkipForward className="size-3.5" />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => { setPlaying(false); setStepIdx(-1); }}>
              Show Min-Cut
            </Button>
            {blockedIds.length > 0 && (
              <Button size="sm" variant="destructive" onClick={() => setBlockedIds([])}>
                <RotateCcw className="size-3.5" /> Clear Quarantines ({blockedIds.length})
              </Button>
            )}
          </div>
        </div>

        {activeStep && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs">
            <GitCommitHorizontal className="size-4 text-primary" />
            <span className="font-medium text-primary">Augmenting Path:</span>
            {activeStep.pathLabels.map((lbl, i) => (
              <span key={`${lbl}-${i}`} className="inline-flex items-center gap-1 font-mono">
                <span className="rounded bg-card px-1.5 py-0.5">{lbl}</span>
                {i < activeStep.pathLabels.length - 1 && <span className="text-muted-foreground">→</span>}
              </span>
            ))}
          </div>
        )}

        <div className="mt-4 h-[520px] w-full overflow-hidden rounded-xl border border-border bg-[#070c0a]">
          <ReactFlow
            nodes={rfNodes}
            edges={rfEdges}
            nodeTypes={nodeTypes}
            onNodeClick={(_, node) => toggleBlock(node.id)}
            fitView
            fitViewOptions={{ padding: 0.14 }}
            minZoom={0.25}
            maxZoom={1.6}
          >
            <Background color="#1c2722" gap={20} />
            <Controls className="!border-border !bg-card !text-foreground" />
          </ReactFlow>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-5 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#c6f432]" /> Active Augmenting Path</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#2ef0a0]" /> Positive Flow Edge</span>
          <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[#ff6b5e]" /> Min-Cut Bottleneck / Quarantined Node</span>
        </div>
      </section>

      {/* Bottom 2-col: Min-Cut & Re-routing + Fibonacci Heap Benchmark */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Min-Cut Edges + Min-Cost Max-Flow Re-Routing */}
        <section className="rounded-2xl border border-border bg-card/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="eyebrow">Min-Cut Bottlenecks & Contingency Re-Routing</p>
              <h3 className="mt-1 font-heading text-lg">Min-Cost Max-Flow (Johnson Potentials + Fib Heap)</h3>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Demand:
              <input
                type="range"
                min={1000}
                max={12000}
                step={500}
                value={demandUnits}
                onChange={(e) => setDemandUnits(Number(e.target.value))}
                className="accent-primary"
              />
              <span className="font-mono text-foreground">{fmtInt(demandUnits)} u</span>
            </label>
          </div>

          <div className="mt-4 grid gap-4">
            <div className="rounded-xl border border-critical/30 bg-critical/5 p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-semibold text-critical">
                <AlertTriangle className="size-3.5" /> Min-Cut Saturated Edges ({maxFlow.minCutEdges.length}) — Total Capacity {fmtInt(maxFlow.minCutValue)}
              </p>
              <ul className="mt-2 grid max-h-36 gap-1.5 overflow-y-auto text-xs">
                {maxFlow.minCutEdges.map((e, i) => (
                  <li key={`${e.from}-${e.to}-${i}`} className="flex items-center justify-between rounded-lg bg-card/70 px-2.5 py-1.5">
                    <span className="font-mono">{e.fromName} → {e.toName} <span className="text-muted-foreground">({e.stage})</span></span>
                    <span className="font-mono text-critical">{fmtInt(e.capacity)} u</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-border bg-muted/40 p-3.5">
              <p className="flex items-center justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5 text-primary"><Route className="size-3.5" /> Minimum-Risk Contingency Routes</span>
                <span className="font-mono text-muted-foreground">Routed {fmtInt(mcmf.totalUnitsRouted)} u · Risk Cost {mcmf.totalRiskCost}</span>
              </p>
              <ul className="mt-2 grid max-h-40 gap-1.5 overflow-y-auto text-xs">
                {mcmf.routes.map((r, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-lg bg-card/70 px-2.5 py-1.5">
                    <span className="truncate font-mono text-[11px]">{r.pathLabels.slice(1, -1).join(" → ")}</span>
                    <span className="shrink-0 font-mono text-success">{fmtInt(r.units)} u (w={r.unitCost})</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Fibonacci Heap vs Binary Heap & Amortized Potential */}
        <section className="rounded-2xl border border-border bg-card/80 p-5">
          <p className="eyebrow">Unit I Amortized Analysis & Unit V Fibonacci Heap</p>
          <h3 className="mt-1 font-heading text-lg">Fibonacci Heap vs Binary Heap inside Johnson&apos;s Algorithm</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Bellman-Ford handles negative organic-rebate weights ({johnson.bellmanFordPasses} passes), then all-pairs Dijkstra runs with both heaps.
            Potential Φ(H) = t(H) + 2·m(H) bounds decreaseKey to O(1) amortized.
          </p>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="h-52 min-w-0">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Key Comparisons & Structural Ops</p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={heapChartData}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="metric" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="Fibonacci Heap" fill="#c6f432" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Binary Heap" fill="#5a8bcc" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="h-52 min-w-0">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Potential Function Φ(H) Trace</p>
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={potentialTrace}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="step" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="potential" name="Potential Φ(H)" stroke="#2ef0a0" fill="#2ef0a0" fillOpacity={0.18} />
                  <Area type="monotone" dataKey="actual" name="Actual Work" stroke="#ffb547" fill="#ffb547" fillOpacity={0.15} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function MetricTile({ label, value, sub, accent }: { label: string; value: string; sub: string; accent: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card/70 p-4">
      <p className="eyebrow">{label}</p>
      <p className={cn("mt-2 font-heading text-2xl tabular-nums", accent)}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{sub}</p>
    </div>
  );
}

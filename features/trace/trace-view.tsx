"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  Background, Controls, Handle, MarkerType, MiniMap, Position, ReactFlow, type Edge, type Node, type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { Boxes, Factory, FlaskConical, Leaf, Package, Sprout, Store, Truck, Warehouse } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge, Code } from "@/components/data/status-badge";
import { fmtDate, fmtDateTime, humanize } from "@/lib/format";
import type { TraceGraph, TraceKind, TraceNode } from "@/services/trace";
import { cn } from "@/lib/utils";

const META: Record<TraceKind, { label: string; icon: React.ElementType; col: number; color: string }> = {
  farm: { label: "Farm", icon: Sprout, col: 0, color: "#8aa86a" },
  supplier: { label: "Supplier", icon: Leaf, col: 1, color: "#d99a38" },
  ingredient_lot: { label: "Ingredient lot", icon: Boxes, col: 2, color: "#b07a3b" },
  test: { label: "Lab test", icon: FlaskConical, col: 3, color: "#8458b0" },
  batch: { label: "Production batch", icon: Factory, col: 3, color: "#285c45" },
  finished_lot: { label: "Finished lot", icon: Package, col: 4, color: "#183d32" },
  warehouse: { label: "Warehouse", icon: Warehouse, col: 5, color: "#3b73b9" },
  shipment: { label: "Shipment", icon: Truck, col: 5, color: "#2f8a5c" },
  retailer: { label: "Shop", icon: Store, col: 6, color: "#c27b5b" },
};
const BAD = new Set(["quarantined", "rejected", "recalled", "fail", "on_hold", "hold"]);

type FlowData = TraceNode & Record<string, unknown>;
const plural = (w: string, n: number) => (n === 1 ? w : w.endsWith("ch") ? `${w}es` : `${w}s`);

function TraceCard({ data }: NodeProps<Node<FlowData>>) {
  const m = META[data.kind];
  const bad = data.status && BAD.has(data.status);
  return (
    <div className={cn("w-[200px] rounded-xl border bg-card px-3 py-2.5 shadow-sm transition-shadow hover:shadow-md",
      data.focus ? "border-primary ring-4 ring-primary/20" : bad ? "border-critical/60" : "border-border")}>
      <Handle type="target" position={Position.Left} className="!size-2 !border-0 !bg-border" />
      <div className="flex items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg text-white" style={{ background: bad ? "#c94c45" : m.color }}><m.icon className="size-3.5" /></span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">{m.label}</p>
          <p className="truncate font-mono text-[12px]">{data.code}</p>
        </div>
      </div>
      <p className="mt-1.5 truncate text-[13px] font-medium">{data.label}</p>
      {(data.status || data.date) && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          {data.status ? <StatusBadge status={data.status} className="px-1.5 py-0 text-[10px]" /> : <span />}
          {data.date && <span>{fmtDate(data.date)}</span>}
        </div>
      )}
      <Handle type="source" position={Position.Right} className="!size-2 !border-0 !bg-border" />
    </div>
  );
}
const nodeTypes = { trace: TraceCard };

function layout(g: TraceGraph): { nodes: Node<FlowData>[]; edges: Edge[] } {
  const cols = new Map<number, TraceNode[]>();
  for (const n of g.nodes) {
    const c = n.kind === "test" ? (g.nodes.some((x) => x.kind === "batch") ? 3.5 : 3) : META[n.kind].col;
    cols.set(c, [...(cols.get(c) ?? []), n]);
  }
  // long columns wrap into sub-columns of at most PER cards so the graph stays readable when fitted
  const PER = 8, COL_W = 250;
  const nodes: Node<FlowData>[] = [];
  let x = 0;
  for (const c of [...cols.keys()].sort((a, b) => a - b)) {
    const list = cols.get(c)!;
    list.sort((a, b) => (a.date ?? a.code).localeCompare(b.date ?? b.code));
    const sub = Math.ceil(list.length / PER);
    list.forEach((n, i) => {
      const sc = Math.floor(i / PER), row = i % PER, inCol = Math.min(PER, list.length - sc * PER);
      nodes.push({ id: n.id, type: "trace", data: n as FlowData,
                   position: { x: x + sc * 225, y: (row - (inCol - 1) / 2) * 112 + (sc % 2) * 40 } });
    });
    x += COL_W + (sub - 1) * 225 + 30;
  }
  const edges: Edge[] = g.edges.map((e) => {
    const target = g.nodes.find((n) => n.id === e.to);
    const bad = target?.status && BAD.has(target.status);
    return {
      id: `${e.from}>${e.to}`, source: e.from, target: e.to, label: e.label, animated: true,
      style: { stroke: bad ? "#c94c45" : "#7b9a86", strokeWidth: 1.6 },
      labelStyle: { fontSize: 10, fill: "#5f655e" }, labelBgStyle: { fill: "#fcfbf7" },
      markerEnd: { type: MarkerType.ArrowClosed, color: bad ? "#c94c45" : "#7b9a86", width: 16, height: 16 },
    };
  });
  return { nodes, edges };
}

export function TraceView({ graph }: { graph: TraceGraph }) {
  const router = useRouter();
  const { nodes, edges } = useMemo(() => layout(graph), [graph]);
  const [tab, setTab] = useState("graph");
  const counts = useMemo(() => {
    const c: Partial<Record<TraceKind, number>> = {};
    graph.nodes.forEach((n) => (c[n.kind] = (c[n.kind] ?? 0) + 1));
    return c;
  }, [graph]);
  return (
    <div className="grid gap-4">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.14em] text-primary uppercase">{graph.direction === "forward" ? "Forward trace" : graph.direction === "backward" ? "Backward trace" : "Full trace"}</p>
          <h2 className="font-heading text-2xl">{graph.title}</h2>
          <p className="text-sm text-muted-foreground">{graph.subtitle}</p>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {(Object.keys(META) as TraceKind[]).filter((k) => counts[k]).map((k) => (
            <li key={k} className="flex items-center gap-1.5 rounded-full border border-border bg-card px-2.5 py-1 text-xs">
              <span className="size-2 rounded-full" style={{ background: META[k].color }} />{counts[k]} {plural(META[k].label.toLowerCase(), counts[k] ?? 0)}
            </li>
          ))}
        </ul>
      </motion.div>
      <Tabs value={tab} onValueChange={(v) => setTab(String(v))}>
        <TabsList><TabsTrigger value="graph">Graph</TabsTrigger><TabsTrigger value="timeline">Timeline</TabsTrigger><TabsTrigger value="table">Table</TabsTrigger></TabsList>
        <TabsContent value="graph">
          <div className="h-[640px] overflow-hidden rounded-2xl border border-border bg-[#f6f6f0]">
            <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} minZoom={0.15}
                       {...(nodes.length > 28
                         ? { defaultViewport: { x: 40 - Math.min(...nodes.map((n) => n.position.x)) * 0.7, y: 320, zoom: 0.7 } }
                         : { fitView: true, fitViewOptions: { padding: 0.15 } })}
                       nodesConnectable={false} proOptions={{ hideAttribution: true }}
                       onNodeClick={(_e, n) => { const h = (n.data as FlowData).href; if (h) router.push(h); }}>
              <Background gap={22} color="#dfe3d6" />
              <MiniMap pannable zoomable nodeColor={(n) => META[(n.data as FlowData).kind].color} className="!rounded-lg !border !border-border" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Starts at the source — drag right along the chain (or use the minimap), scroll to zoom, click a card to open its record. Red edges lead to quarantined, held, recalled or failed records.</p>
        </TabsContent>
        <TabsContent value="timeline">
          <ol className="relative ml-3 border-l-2 border-border py-2">
            {graph.events.map((e, i) => {
              const m = META[e.kind];
              return (
                <motion.li key={i} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i * 0.03, 0.9) }} className="mb-4 ml-6">
                  <span className="absolute -left-[14px] grid size-6 place-items-center rounded-full text-white" style={{ background: m.color }}><m.icon className="size-3" /></span>
                  <p className="text-xs text-muted-foreground">{fmtDateTime(e.at)}</p>
                  <p className="text-sm font-medium">{e.href ? <Link href={e.href} className="hover:text-primary hover:underline">{e.title}</Link> : e.title}</p>
                  <p className="text-xs text-muted-foreground">{e.detail}</p>
                </motion.li>
              );
            })}
          </ol>
        </TabsContent>
        <TabsContent value="table">
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <caption className="sr-only">Records in this trace</caption>
              <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-4 py-2">Type</th><th className="px-4 py-2">Code</th><th className="px-4 py-2">Name</th><th className="px-4 py-2">Date</th><th className="px-4 py-2">Status</th></tr></thead>
              <tbody>
                {[...graph.nodes].sort((a, b) => META[a.kind].col - META[b.kind].col).map((n) => (
                  <tr key={n.id} className="border-b border-border/60 last:border-0">
                    <td className="px-4 py-2 whitespace-nowrap">{META[n.kind].label}</td>
                    <td className="px-4 py-2">{n.href ? <Link href={n.href} className="hover:underline"><Code>{n.code}</Code></Link> : <Code>{n.code}</Code>}</td>
                    <td className="px-4 py-2">{n.label}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{n.date ? fmtDate(n.date) : "—"}</td>
                    <td className="px-4 py-2">{n.status ? <StatusBadge status={n.status} /> : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>
      <span className="sr-only">{humanize(graph.direction)}</span>
    </div>
  );
}

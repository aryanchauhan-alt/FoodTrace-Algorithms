import { BinaryMinHeap, FibonacciHeap, type HeapHandle, type HeapStats, type MinPriorityQueue } from "./fibonacci-heap";

/**
 * Unit III (Bellman-Ford, DAG Shortest Paths, Johnson's Algorithm, Max-Flow / Min-Cut)
 * + Beyond-Syllabus Extension (Min-Cost Max-Flow via Successive Shortest Paths with
 * Johnson Potentials + Fibonacci Heap Dijkstra).
 */

export type FlowNodeKind = "source" | "farm" | "supplier" | "factory" | "warehouse" | "retailer" | "sink";

export type FlowNodeInput = {
  id: string;
  kind: FlowNodeKind;
  code: string;
  name: string;
  capacity?: number;
  riskScore?: number; // [0, 1] failure probability from lot_risk_scores
  organicBonus?: boolean;
};

export type FlowEdgeInput = {
  from: string;
  to: string;
  stage: string;
  capacity: number;
  cost: number; // may be negative on certified organic / rebate legs to exercise Bellman-Ford + Johnson reweighting
};

export type AugmentingStep = {
  step: number;
  path: string[];
  pathLabels: string[];
  bottleneck: number;
  cumulativeFlow: number;
  edgeFlows: Record<string, number>;
};

export type MaxFlowResult = {
  maxFlow: number;
  minCutValue: number;
  sourceSideNodes: string[];
  sinkSideNodes: string[];
  minCutEdges: { from: string; to: string; fromName: string; toName: string; capacity: number; stage: string }[];
  steps: AugmentingStep[];
  finalEdgeFlows: Record<string, number>;
  elapsedMs: number;
};

const STAGE_ORDER: Record<FlowNodeKind, number> = {
  source: 0,
  farm: 1,
  supplier: 2,
  factory: 3,
  warehouse: 4,
  retailer: 5,
  sink: 6,
};

/**
 * Edmonds-Karp (Ford-Fulkerson with BFS shortest augmenting paths).
 * Runs in O(V * E^2) worst-case and produces the exact S-T Min-Cut via residual reachability.
 */
export function runEdmondsKarp(
  nodes: FlowNodeInput[],
  edges: FlowEdgeInput[],
  sourceId: string,
  sinkId: string,
  blockedNodeIds: Set<string> = new Set(),
): MaxFlowResult {
  const t0 = performance.now();
  const activeNodes = nodes.filter((n) => !blockedNodeIds.has(n.id));
  const activeIds = new Set(activeNodes.map((n) => n.id));
  const nameMap = new Map(nodes.map((n) => [n.id, `${n.code || n.name}`]));

  // Build residual adjacency list
  type ResEdge = { to: string; rev: number; cap: number; flow: number; origKey?: string; stage?: string };
  const adj = new Map<string, ResEdge[]>();
  for (const n of activeNodes) adj.set(n.id, []);

  const validEdges = edges.filter((e) => activeIds.has(e.from) && activeIds.has(e.to) && e.capacity > 0);
  for (const e of validEdges) {
    const fwd: ResEdge = { to: e.to, rev: adj.get(e.to)!.length, cap: Math.round(e.capacity), flow: 0, origKey: `${e.from}>${e.to}`, stage: e.stage };
    const bwd: ResEdge = { to: e.from, rev: adj.get(e.from)!.length, cap: 0, flow: 0 };
    adj.get(e.from)!.push(fwd);
    adj.get(e.to)!.push(bwd);
  }

  let maxFlow = 0;
  const steps: AugmentingStep[] = [];
  const edgeFlows: Record<string, number> = {};

  while (true) {
    const parent = new Map<string, { u: string; edgeIdx: number }>();
    const visited = new Set<string>([sourceId]);
    const q: string[] = [sourceId];

    while (q.length && !visited.has(sinkId)) {
      const u = q.shift()!;
      const list = adj.get(u) ?? [];
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!visited.has(e.to) && e.cap - e.flow > 0) {
          visited.add(e.to);
          parent.set(e.to, { u, edgeIdx: i });
          q.push(e.to);
        }
      }
    }

    if (!visited.has(sinkId)) break;

    let bottleneck = Infinity;
    const path: string[] = [sinkId];
    for (let v = sinkId; v !== sourceId; ) {
      const p = parent.get(v)!;
      const e = adj.get(p.u)![p.edgeIdx];
      bottleneck = Math.min(bottleneck, e.cap - e.flow);
      path.push(p.u);
      v = p.u;
    }
    path.reverse();

    for (let v = sinkId; v !== sourceId; ) {
      const p = parent.get(v)!;
      const fwd = adj.get(p.u)![p.edgeIdx];
      const bwd = adj.get(v)![fwd.rev];
      fwd.flow += bottleneck;
      bwd.flow -= bottleneck;
      if (fwd.origKey) edgeFlows[fwd.origKey] = fwd.flow;
      v = p.u;
    }

    maxFlow += bottleneck;
    if (steps.length < 40) {
      steps.push({
        step: steps.length + 1,
        path,
        pathLabels: path.map((id) => nameMap.get(id) ?? id),
        bottleneck,
        cumulativeFlow: maxFlow,
        edgeFlows: { ...edgeFlows },
      });
    }
  }

  // Residual BFS from sourceId identifies the S-side of the Min-Cut
  const sSide = new Set<string>([sourceId]);
  const rq: string[] = [sourceId];
  while (rq.length) {
    const u = rq.shift()!;
    for (const e of adj.get(u) ?? []) {
      if (!sSide.has(e.to) && e.cap - e.flow > 0) {
        sSide.add(e.to);
        rq.push(e.to);
      }
    }
  }

  const minCutEdges: MaxFlowResult["minCutEdges"] = [];
  let minCutValue = 0;
  for (const e of validEdges) {
    if (sSide.has(e.from) && !sSide.has(e.to)) {
      const cap = Math.round(e.capacity);
      minCutValue += cap;
      minCutEdges.push({
        from: e.from,
        to: e.to,
        fromName: nameMap.get(e.from) ?? e.from,
        toName: nameMap.get(e.to) ?? e.to,
        capacity: cap,
        stage: e.stage,
      });
    }
  }

  return {
    maxFlow,
    minCutValue,
    sourceSideNodes: [...sSide],
    sinkSideNodes: activeNodes.map((n) => n.id).filter((id) => !sSide.has(id)),
    minCutEdges,
    steps,
    finalEdgeFlows: edgeFlows,
    elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000,
  };
}

export type JohnsonResult = {
  hasNegativeCycle: boolean;
  potentials: Record<string, number>;
  bellmanFordPasses: number;
  reweightedEdges: { from: string; to: string; originalWeight: number; reweighted: number }[];
  shortestPathExample: { fromName: string; toName: string; cost: number; nodes: string[]; nodeLabels: string[] } | null;
  allPairsReachableCount: number;
  fibonacciStats: HeapStats;
  binaryStats: HeapStats;
  fibonacciMs: number;
  binaryMs: number;
};

/**
 * Johnson's Algorithm for Sparse Graphs (Unit III) with Fibonacci Heap vs Binary Heap (Unit V).
 * Combines:
 * 1. Super-vertex s -> Bellman-Ford to compute potentials h(v) and handle negative quality-rebate edges
 * 2. Edge reweighting w'(u,v) = w(u,v) + h(u) - h(v) >= 0
 * 3. V runs of Dijkstra using Fibonacci Heap (and Binary Heap for side-by-side benchmarking).
 */
export function runJohnsonWithHeapBenchmark(
  nodes: FlowNodeInput[],
  edges: FlowEdgeInput[],
  blockedNodeIds: Set<string> = new Set(),
): JohnsonResult {
  const active = nodes.filter((n) => !blockedNodeIds.has(n.id) && n.kind !== "source" && n.kind !== "sink");
  const ids = active.map((n) => n.id);
  const idSet = new Set(ids);
  const validEdges = edges.filter((e) => idSet.has(e.from) && idSet.has(e.to));
  const nameMap = new Map(active.map((n) => [n.id, n.name || n.code]));

  // Step 1: Bellman-Ford from virtual super-source __q__ with 0-weight edges to all vertices
  const h = new Map<string, number>(ids.map((id) => [id, 0]));
  let passes = 0;
  let negCycle = false;

  for (let i = 0; i < ids.length; i++) {
    let changed = false;
    passes++;
    for (const e of validEdges) {
      const du = h.get(e.from)!;
      const dv = h.get(e.to)!;
      if (du + e.cost < dv - 1e-9) {
        h.set(e.to, du + e.cost);
        changed = true;
        if (i === ids.length - 1) negCycle = true;
      }
    }
    if (!changed) break;
  }

  // Step 2: Reweight edges so w'(u,v) >= 0
  const adj = new Map<string, { to: string; wPrime: number; origW: number }[]>(ids.map((id) => [id, []]));
  const reweightedEdges: JohnsonResult["reweightedEdges"] = [];
  for (const e of validEdges) {
    const wp = Math.max(0, e.cost + h.get(e.from)! - h.get(e.to)!);
    adj.get(e.from)!.push({ to: e.to, wPrime: wp, origW: e.cost });
    reweightedEdges.push({ from: e.from, to: e.to, originalWeight: Math.round(e.cost * 100) / 100, reweighted: Math.round(wp * 100) / 100 });
  }

  const runAllPairsDijkstra = (makeHeap: () => MinPriorityQueue<string>, recordFirst: boolean) => {
    const t0 = performance.now();
    let bestPath: JohnsonResult["shortestPathExample"] = null;
    let reachable = 0;
    let aggStats: HeapStats | null = null;

    for (let run = 0; run < ids.length; run++) {
      const src = ids[run];
      const heap = makeHeap();
      const dist = new Map<string, number>();
      const parent = new Map<string, string>();
      const handles = new Map<string, HeapHandle<string>>();

      for (const v of ids) {
        const d = v === src ? 0 : Infinity;
        dist.set(v, d);
        handles.set(v, heap.insert(d, v));
      }

      while (!heap.isEmpty()) {
        const min = heap.extractMin()!;
        if (!Number.isFinite(min.key)) break;
        const u = min.value;
        for (const e of adj.get(u) ?? []) {
          const alt = min.key + e.wPrime;
          if (alt < dist.get(e.to)! - 1e-9) {
            dist.set(e.to, alt);
            parent.set(e.to, u);
            heap.decreaseKey(handles.get(e.to)!, alt);
          }
        }
      }

      const st = heap.stats();
      if (!aggStats) {
        aggStats = st;
      } else {
        aggStats.comparisons += st.comparisons;
        aggStats.structuralOps += st.structuralOps;
        aggStats.cascadingCuts += st.cascadingCuts;
        if (recordFirst && st.amortizedTrace.length > aggStats.amortizedTrace.length) {
          aggStats.amortizedTrace = st.amortizedTrace;
        }
      }

      const srcNode = active[run];
      for (const dstNode of active) {
        if (dstNode.id === src) continue;
        const dPrime = dist.get(dstNode.id)!;
        if (!Number.isFinite(dPrime)) continue;
        reachable++;
        const trueDist = dPrime - h.get(src)! + h.get(dstNode.id)!;
        if (srcNode.kind === "farm" && dstNode.kind === "retailer") {
          if (!bestPath || trueDist < bestPath.cost) {
            const chain: string[] = [dstNode.id];
            let cur = dstNode.id;
            while (parent.has(cur)) {
              cur = parent.get(cur)!;
              chain.push(cur);
            }
            chain.reverse();
            bestPath = {
              fromName: nameMap.get(src) ?? src,
              toName: nameMap.get(dstNode.id) ?? dstNode.id,
              cost: Math.round(trueDist * 100) / 100,
              nodes: chain,
              nodeLabels: chain.map((id) => nameMap.get(id) ?? id),
            };
          }
        }
      }
    }

    return {
      elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000,
      bestPath,
      reachable,
      stats: aggStats!,
    };
  };

  const fib = runAllPairsDijkstra(() => new FibonacciHeap<string>(true), true);
  const bin = runAllPairsDijkstra(() => new BinaryMinHeap<string>(), false);

  return {
    hasNegativeCycle: negCycle,
    potentials: Object.fromEntries([...h.entries()].map(([k, v]) => [k, Math.round(v * 100) / 100])),
    bellmanFordPasses: passes,
    reweightedEdges: reweightedEdges.slice(0, 30),
    shortestPathExample: fib.bestPath,
    allPairsReachableCount: fib.reachable,
    fibonacciStats: fib.stats,
    binaryStats: bin.stats,
    fibonacciMs: fib.elapsedMs,
    binaryMs: bin.elapsedMs,
  };
}

export type MinCostFlowResult = {
  totalUnitsRouted: number;
  totalRiskCost: number;
  routes: { path: string[]; pathLabels: string[]; units: number; unitCost: number }[];
  elapsedMs: number;
};

/**
 * Min-Cost Max-Flow (Successive Shortest Path with Johnson Potentials + Fibonacci Heap Dijkstra).
 * Re-routes up to `demandUnits` around any quarantined nodes at minimum total risk+cost.
 */
export function runMinCostMaxFlow(
  nodes: FlowNodeInput[],
  edges: FlowEdgeInput[],
  sourceId: string,
  sinkId: string,
  demandUnits: number,
  blockedNodeIds: Set<string> = new Set(),
): MinCostFlowResult {
  const t0 = performance.now();
  const active = nodes.filter((n) => !blockedNodeIds.has(n.id));
  const activeIds = new Set(active.map((n) => n.id));
  const nameMap = new Map(nodes.map((n) => [n.id, n.code || n.name]));

  type McmfEdge = { to: string; rev: number; cap: number; flow: number; cost: number };
  const adj = new Map<string, McmfEdge[]>();
  for (const n of active) adj.set(n.id, []);

  for (const e of edges) {
    if (!activeIds.has(e.from) || !activeIds.has(e.to) || e.capacity <= 0) continue;
    const cap = Math.round(e.capacity);
    adj.get(e.from)!.push({ to: e.to, rev: adj.get(e.to)!.length, cap, flow: 0, cost: e.cost });
    adj.get(e.to)!.push({ to: e.from, rev: adj.get(e.from)!.length, cap: 0, flow: 0, cost: -e.cost });
  }

  // Initial potentials via DAG topological order (or Bellman-Ford)
  const sorted = [...active].sort((a, b) => STAGE_ORDER[a.kind] - STAGE_ORDER[b.kind]);
  const pot = new Map<string, number>(active.map((n) => [n.id, n.id === sourceId ? 0 : Infinity]));
  for (const u of sorted) {
    const du = pot.get(u.id)!;
    if (!Number.isFinite(du)) continue;
    for (const e of adj.get(u.id) ?? []) {
      if (e.cap > 0 && du + e.cost < pot.get(e.to)!) {
        pot.set(e.to, du + e.cost);
      }
    }
  }
  for (const [k, v] of pot) if (!Number.isFinite(v)) pot.set(k, 0);

  let routed = 0;
  let totalCost = 0;
  const routes: MinCostFlowResult["routes"] = [];

  while (routed < demandUnits) {
    const dist = new Map<string, number>(active.map((n) => [n.id, n.id === sourceId ? 0 : Infinity]));
    const parent = new Map<string, { u: string; idx: number }>();
    const heap = new FibonacciHeap<string>();
    const handles = new Map<string, HeapHandle<string>>();
    for (const n of active) handles.set(n.id, heap.insert(dist.get(n.id)!, n.id));

    while (!heap.isEmpty()) {
      const top = heap.extractMin()!;
      if (!Number.isFinite(top.key)) break;
      const u = top.value;
      if (top.key > dist.get(u)! + 1e-9) continue;

      const list = adj.get(u) ?? [];
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e.cap - e.flow <= 0) continue;
        const rc = e.cost + pot.get(u)! - pot.get(e.to)!;
        const alt = dist.get(u)! + Math.max(0, rc);
        if (alt < dist.get(e.to)! - 1e-9) {
          dist.set(e.to, alt);
          parent.set(e.to, { u, idx: i });
          heap.decreaseKey(handles.get(e.to)!, alt);
        }
      }
    }

    if (!Number.isFinite(dist.get(sinkId)!)) break;

    for (const n of active) {
      if (Number.isFinite(dist.get(n.id)!)) {
        pot.set(n.id, pot.get(n.id)! + dist.get(n.id)!);
      }
    }

    let add = demandUnits - routed;
    const path: string[] = [sinkId];
    let pathUnitCost = 0;
    for (let v = sinkId; v !== sourceId; ) {
      const p = parent.get(v)!;
      const e = adj.get(p.u)![p.idx];
      add = Math.min(add, e.cap - e.flow);
      pathUnitCost += e.cost;
      path.push(p.u);
      v = p.u;
    }
    path.reverse();

    for (let v = sinkId; v !== sourceId; ) {
      const p = parent.get(v)!;
      const fwd = adj.get(p.u)![p.idx];
      const bwd = adj.get(v)![fwd.rev];
      fwd.flow += add;
      bwd.flow -= add;
      v = p.u;
    }

    routed += add;
    totalCost += add * pathUnitCost;
    if (routes.length < 15) {
      routes.push({
        path,
        pathLabels: path.map((id) => nameMap.get(id) ?? id),
        units: add,
        unitCost: Math.round(pathUnitCost * 100) / 100,
      });
    }
  }

  return {
    totalUnitsRouted: routed,
    totalRiskCost: Math.round(totalCost * 100) / 100,
    routes,
    elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000,
  };
}

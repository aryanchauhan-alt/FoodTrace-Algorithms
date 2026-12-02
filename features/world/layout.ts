import type { NetNode, NodeKind } from "@/features/world/types";

/** World layout: the supply chain flows west → east. Farms keep their real relative geography. */
export const STAGE_X: Record<NodeKind | "consumer", number> = {
  farm: -32, supplier: -16, factory: 0, warehouse: 15, retailer: 29, consumer: 41,
};
const SPREAD_Z = 17;

export type Placed = NetNode & { x: number; z: number };

export function layoutNodes(nodes: NetNode[]): Placed[] {
  const out: Placed[] = [];
  const farms = nodes.filter((n) => n.kind === "farm");
  const lats = farms.map((f) => Number(f.lat ?? 0)), lngs = farms.map((f) => Number(f.lng ?? 0));
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  for (const f of farms) {
    const nx = maxLng > minLng ? (Number(f.lng) - minLng) / (maxLng - minLng) : 0.5;
    const nz = maxLat > minLat ? (Number(f.lat) - minLat) / (maxLat - minLat) : 0.5;
    out.push({ ...f, x: STAGE_X.farm - 6 + nx * 12, z: (0.5 - nz) * 2 * SPREAD_Z });   // north = far side
  }
  for (const kind of ["supplier", "factory", "warehouse", "retailer"] as const) {
    const col = nodes.filter((n) => n.kind === kind).sort((a, b) => (a.code ?? a.name).localeCompare(b.code ?? b.name));
    col.forEach((n, i) => {
      const t = col.length === 1 ? 0.5 : i / (col.length - 1);
      const zig = kind === "retailer" ? (i % 2 ? 2.2 : -2.2) : 0;     // stagger long columns
      out.push({ ...n, x: STAGE_X[kind] + zig, z: (t - 0.5) * 2 * SPREAD_Z * (kind === "factory" ? 0.55 : 0.92) });
    });
  }
  return out;
}

/** Deterministic pseudo-random generator so the scenery is identical on every load. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export const PALETTE = {
  ground: "#e7ead9", field1: "#b9c98f", field2: "#d9c27a", field3: "#9fb57a", soil: "#a88a62",
  road: "#d8cfb8", barn: "#9c4a3c", roof: "#5d3a2e", silo: "#e9e4d6", wall: "#f4f1e8", factory: "#cfd6d0",
  chimney: "#7d8580", shed: "#c9cfc4", shedRoof: "#285c45", shop: "#fbf6ea", awningA: "#d99a38", awningB: "#fffaf0",
  tree: "#3f7a5d", trunk: "#7a5a3a", truck: "#fcfbf7", cab: "#285c45", danger: "#c94c45", glow: "#ffd27a",
  stage: { harvest: "#8aa86a", supply: "#d99a38", storage: "#3b73b9", distribution: "#285c45" },
} as const;

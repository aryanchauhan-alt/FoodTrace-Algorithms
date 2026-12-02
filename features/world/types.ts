export type NodeKind = "farm" | "supplier" | "factory" | "warehouse" | "retailer";
export type Stage = "harvest" | "supply" | "storage" | "distribution";

export type NetNode = {
  id: string; kind: NodeKind; name: string; place?: string | null; code?: string;
  lat?: number | null; lng?: number | null; tag?: string | null;
};
export type NetFlow = { from: string; to: string; stage: Stage; count?: number; volume?: number };
export type Network = { nodes: NetNode[]; flows: NetFlow[] };

/** Nodes and flows touched by a contaminated lot (computed server-side from recall_impact()). */
export type Contamination = {
  lot: { id: string; code: string; ingredient: string; status: string };
  waves: string[][];                 // node ids reached at each stage, in order of spread
  flows: { from: string; to: string }[];
  totals: { batches: number; finished_lots: number; units_affected: number; units_in_warehouses: number;
            warehouses: number; shipments: number; units_shipped: number; retailers: number };
};

export const KIND_LABEL: Record<NodeKind, string> = {
  farm: "Farm", supplier: "Supplier", factory: "Factory", warehouse: "Warehouse", retailer: "Retailer",
};

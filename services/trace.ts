import "server-only";
import { createClient } from "@/lib/supabase/server";

export type TraceKind = "farm" | "supplier" | "ingredient_lot" | "batch" | "finished_lot" | "warehouse" | "shipment" | "retailer" | "test";
export type TraceNode = { id: string; kind: TraceKind; code: string; label: string; status?: string | null; date?: string | null; href?: string; focus?: boolean; tainted?: boolean };
export type TraceEdge = { from: string; to: string; label?: string; tainted?: boolean };
export type TraceEvent = { at: string; kind: TraceKind; title: string; detail: string; href?: string };
export type TraceGraph = { direction: "forward" | "backward" | "both"; title: string; subtitle: string; nodes: TraceNode[]; edges: TraceEdge[]; events: TraceEvent[] };

const BAD_STATUS = new Set(["quarantined", "rejected", "recalled", "fail", "on_hold", "hold"]);
const isBadStatus = (st: string | null | undefined) => Boolean(st && BAD_STATUS.has(st));

/* Graph builders over the trace_* SQL functions. Everything runs as the signed-in user (RLS). */

type Obj = Record<string, unknown>;
const S = (v: unknown) => (v == null ? "" : String(v));

class Builder {
  nodes = new Map<string, TraceNode>();
  edges = new Map<string, TraceEdge>();
  events: TraceEvent[] = [];
  node(n: TraceNode) {
    const ex = this.nodes.get(n.id);
    const bad = Boolean(n.tainted || isBadStatus(n.status));
    this.nodes.set(n.id, ex ? { ...ex, ...n, focus: ex.focus || n.focus, tainted: Boolean(ex.tainted || bad) } : { ...n, tainted: bad });
    return n.id;
  }
  edge(from: string, to: string, label?: string, tainted = false) {
    if (from && to) {
      const k = `${from}>${to}`;
      const ex = this.edges.get(k);
      this.edges.set(k, { from, to, label: label ?? ex?.label, tainted: Boolean(ex?.tainted || tainted) });
    }
  }
  event(e: TraceEvent) { if (e.at) this.events.push(e); }
  out(direction: TraceGraph["direction"], title: string, subtitle: string): TraceGraph {
    return { direction, title, subtitle, nodes: [...this.nodes.values()], edges: [...this.edges.values()],
             events: this.events.sort((a, b) => a.at.localeCompare(b.at)) };
  }
}

function addDownstream(b: Builder, lotId: string, inventory: Obj[], shipments: Obj[], lotTainted = false) {
  for (const s of inventory.filter((i) => S(i.finished_lot_id) === lotId)) {
    const wid = `wh:${S(s.warehouse_id)}`;
    const t = Boolean(lotTainted || isBadStatus(S(s.status)));
    b.node({ id: wid, kind: "warehouse", code: S(s.warehouse_code), label: S(s.warehouse_name), href: `/app/warehouses/${S(s.warehouse_id)}`, tainted: t });
    b.edge(`fl:${lotId}`, wid, `${S(s.quantity_on_hand)} in stock`, t);
  }
  for (const sh of shipments.filter((x) => S(x.finished_lot_id) === lotId)) {
    const sid = `sh:${S(sh.id ?? sh.shipment_id)}`;
    const t = Boolean(lotTainted || isBadStatus(S(sh.status)));
    b.node({ id: sid, kind: "shipment", code: S(sh.shipment_code), label: `${S(sh.quantity_units)} units`, status: S(sh.status), date: S(sh.dispatched_at), href: `/app/shipments/${S(sh.id ?? sh.shipment_id)}`, tainted: t });
    b.edge(`fl:${lotId}`, sid, undefined, t);
    const rid = `rt:${S(sh.retailer_id)}`;
    b.node({ id: rid, kind: "retailer", code: S(sh.retailer_city), label: S(sh.retailer_name), href: `/app/retailers/${S(sh.retailer_id)}`, tainted: t });
    b.edge(sid, rid, undefined, t);
    b.event({ at: S(sh.dispatched_at), kind: "shipment", title: `${S(sh.shipment_code)} dispatched`, detail: `${S(sh.quantity_units)} units to ${S(sh.retailer_name)}`, href: `/app/shipments/${S(sh.id ?? sh.shipment_id)}` });
    if (sh.delivered_at) b.event({ at: S(sh.delivered_at), kind: "retailer", title: `Delivered to ${S(sh.retailer_name)}`, detail: S(sh.shipment_code) });
  }
}

export async function traceForward(lotId: string): Promise<TraceGraph | null> {
  const sb = await createClient();
  const { data } = await sb.rpc("trace_forward", { p_ingredient_lot_id: lotId });
  if (!data) return null;
  const t = data as unknown as { source: Obj; batches: Obj[]; finished_lots: Obj[]; inventory: Obj[]; shipments: Obj[]; tests: Obj[] };
  const s = t.source, b = new Builder();
  const hasFailedTest = t.tests.some((q) => isBadStatus(S(q.result)));
  const srcTainted = isBadStatus(S(s.status)) || hasFailedTest;
  const lot = b.node({ id: `il:${S(s.id)}`, kind: "ingredient_lot", code: S(s.lot_code), label: S(s.ingredient_name), status: S(s.status), date: S(s.received_date), href: `/app/ingredient-lots/${S(s.id)}`, focus: true, tainted: srcTainted });
  b.event({ at: S(s.harvest_date), kind: "farm", title: `Harvested at ${S(s.farm_name)}`, detail: S(s.ingredient_name) });
  if (s.received_date) b.event({ at: S(s.received_date), kind: "ingredient_lot", title: `${S(s.lot_code)} received`, detail: `at ${S(s.factory_name)} from ${S(s.supplier_name)}` });
  for (const q of t.tests) {
    const failed = isBadStatus(S(q.result));
    const qid = b.node({ id: `qt:${S(q.id)}`, kind: "test", code: S(q.test_code), label: S(q.parameter), status: S(q.result), date: S(q.tested_at), href: `/app/quality/${S(q.id)}`, tainted: failed });
    b.edge(lot, qid, "tested", failed);
    b.event({ at: S(q.tested_at), kind: "test", title: `${S(q.test_code)} ${S(q.result)}`, detail: `${S(q.parameter)} ${S(q.measured_value)} ${S(q.unit)}`, href: `/app/quality/${S(q.id)}` });
  }
  for (const bt of t.batches) {
    const btTainted = srcTainted || isBadStatus(S(bt.status));
    const bid = b.node({ id: `pb:${S(bt.id)}`, kind: "batch", code: S(bt.batch_code), label: S(bt.product_name), status: S(bt.status), date: S(bt.started_at), href: `/app/production/${S(bt.id)}`, tainted: btTainted });
    b.edge(lot, bid, `${S(bt.quantity_used)} used`, btTainted);
    b.event({ at: S(bt.started_at), kind: "batch", title: `${S(bt.batch_code)} started`, detail: `${S(bt.product_name)} at ${S(bt.factory_name)}`, href: `/app/production/${S(bt.id)}` });
  }
  for (const fl of t.finished_lots) {
    const flTainted = srcTainted || isBadStatus(S(fl.status));
    const fid = b.node({ id: `fl:${S(fl.id)}`, kind: "finished_lot", code: S(fl.lot_code), label: `${S(fl.quantity_units)} units`, status: S(fl.status), date: S(fl.packaged_on), href: `/app/finished-lots/${S(fl.id)}`, tainted: flTainted });
    b.edge(`pb:${S(fl.batch_id)}`, fid, "packed", flTainted);
    addDownstream(b, S(fl.id), t.inventory, t.shipments, flTainted);
  }
  return b.out("forward", `${S(s.ingredient_name)} · ${S(s.lot_code)}`, `Forward trace from ${S(s.farm_name)} (${S(s.supplier_name)}) downstream to batches, warehouses & shops`);
}

export async function traceBackward(lotId: string, includeDownstream = false): Promise<TraceGraph | null> {
  const sb = await createClient();
  const [{ data }, downstream] = await Promise.all([
    sb.rpc("trace_backward", { p_finished_lot_id: lotId }),
    includeDownstream
      ? Promise.all([
          sb.from("inventory").select("finished_lot_id, warehouse_id, quantity_on_hand, warehouse:warehouse_id(name, warehouse_code)").eq("finished_lot_id", lotId),
          sb.from("shipment_item").select("finished_lot_id, quantity_units, shipment:shipment_id(id, shipment_code, status, dispatched_at, delivered_at, retailer_id, retailer:retailer_id(name, city))").eq("finished_lot_id", lotId),
        ])
      : Promise.resolve(null),
  ]);
  if (!data) return null;
  const t = data as unknown as { source: Obj; inputs: Obj[]; tests: Obj[]; recalls: Obj[] };
  const s = t.source, b = new Builder();
  const flFailed = t.tests.some((q) => q.finished_lot_id && isBadStatus(S(q.result)));
  const anyInputBad = t.inputs.some((i) => isBadStatus(S(i.status)));
  const flTainted = isBadStatus(S(s.status)) || flFailed || anyInputBad;
  const bid = b.node({ id: `pb:${S(s.batch_id)}`, kind: "batch", code: S(s.batch_code), label: S(s.product_name), date: S(s.started_at), href: `/app/production/${S(s.batch_id)}`, tainted: flTainted });
  const fid = b.node({ id: `fl:${S(s.id)}`, kind: "finished_lot", code: S(s.lot_code), label: `${S(s.quantity_units)} units`, status: S(s.status), date: S(s.packaged_on), href: `/app/finished-lots/${S(s.id)}`, focus: true, tainted: flTainted });
  b.edge(fid, bid, "from batch", flTainted);
  b.event({ at: S(s.started_at), kind: "batch", title: `${S(s.batch_code)} produced`, detail: `${S(s.product_name)} at ${S(s.factory_name)}` });
  b.event({ at: S(s.packaged_on), kind: "finished_lot", title: `${S(s.lot_code)} packed`, detail: `${S(s.quantity_units)} units` });
  for (const i of t.inputs) {
    const ilFailed = t.tests.some((q) => !q.finished_lot_id && S(q.ingredient_lot_id) === S(i.id) && isBadStatus(S(q.result)));
    const ilTainted = isBadStatus(S(i.status)) || ilFailed;
    const il = b.node({ id: `il:${S(i.id)}`, kind: "ingredient_lot", code: S(i.lot_code), label: S(i.ingredient_name), status: S(i.status), date: S(i.received_date), href: `/app/ingredient-lots/${S(i.id)}`, tainted: ilTainted });
    b.edge(bid, il, `${S(i.quantity_used)} ${S(i.unit)}`, ilTainted);
    const sp = b.node({ id: `sp:${S(i.supplier_id)}`, kind: "supplier", code: S(i.supplier_code), label: S(i.supplier_name), href: `/app/suppliers/${S(i.supplier_id)}`, tainted: ilTainted });
    const fa = b.node({ id: `fa:${S(i.farm_id)}`, kind: "farm", code: S(i.farm_code), label: S(i.farm_name), href: `/app/farms/${S(i.farm_id)}`, tainted: ilTainted });
    b.edge(il, sp, "supplied by", ilTainted);
    b.edge(sp, fa, "grown at", ilTainted);
    b.event({ at: S(i.harvest_date), kind: "farm", title: `${S(i.ingredient_name)} harvested`, detail: `${S(i.farm_name)}, ${S(i.farm_district)}` });
  }
  for (const q of t.tests) {
    const target = q.finished_lot_id ? fid : `il:${S(q.ingredient_lot_id)}`;
    const qFailed = isBadStatus(S(q.result));
    const qid = b.node({ id: `qt:${S(q.id)}`, kind: "test", code: S(q.test_code), label: S(q.parameter), status: S(q.result), date: S(q.tested_at), href: `/app/quality/${S(q.id)}`, tainted: qFailed });
    b.edge(target, qid, "tested", qFailed);
    b.event({ at: S(q.tested_at), kind: "test", title: `${S(q.test_code)} ${S(q.result)}`, detail: S(q.parameter), href: `/app/quality/${S(q.id)}` });
  }
  if (downstream) {
    const [{ data: stock }, { data: ships }] = downstream;
    const inv = (stock ?? []).filter((r) => r.quantity_on_hand > 0).map((r) => ({ finished_lot_id: r.finished_lot_id, warehouse_id: r.warehouse_id, quantity_on_hand: r.quantity_on_hand, warehouse_name: r.warehouse?.name, warehouse_code: r.warehouse?.warehouse_code }));
    const sh = (ships ?? []).filter((r) => r.shipment).map((r) => ({ finished_lot_id: r.finished_lot_id, quantity_units: r.quantity_units, id: r.shipment!.id, shipment_code: r.shipment!.shipment_code,
      status: r.shipment!.status, dispatched_at: r.shipment!.dispatched_at, delivered_at: r.shipment!.delivered_at, retailer_id: r.shipment!.retailer_id, retailer_name: r.shipment!.retailer?.name, retailer_city: r.shipment!.retailer?.city }));
    addDownstream(b, S(s.id), inv as Obj[], sh as Obj[], flTainted);
    return b.out("both", `${S(s.product_name)} · ${S(s.lot_code)}`, "Backward to every farm, forward to every shop");
  }
  return b.out("backward", `${S(s.product_name)} · ${S(s.lot_code)}`, `Backward trace from finished pack back to batch, ${t.inputs.length} ingredient lots, suppliers & farms`);
}

export async function traceBatch(batchId: string): Promise<TraceGraph | null> {
  const sb = await createClient();
  const { data: lots } = await sb.from("finished_lot").select("id").eq("batch_id", batchId).order("lot_code");
  if (!lots?.length) {
    const { data: inp } = await sb.from("batch_input").select("ingredient_lot_id").eq("batch_id", batchId).limit(1);
    return inp?.[0] ? traceForward(inp[0].ingredient_lot_id) : null;
  }
  const graphs = (await Promise.all(lots.map((l) => traceBackward(l.id, true)))).filter(Boolean) as TraceGraph[];
  const b = new Builder();
  for (const g of graphs) { g.nodes.forEach((n) => b.node({ ...n, focus: n.kind === "batch" })); g.edges.forEach((e) => b.edge(e.from, e.to, e.label, e.tainted)); g.events.forEach((e) => b.event(e)); }
  const seen = new Set<string>(); b.events = b.events.filter((e) => { const k = e.at + e.title; if (seen.has(k)) return false; seen.add(k); return true; });
  return b.out("both", graphs[0].title.split(" · ")[0] + " · batch", "Every input and every output of this production batch");
}

export async function traceShipment(shipmentId: string): Promise<TraceGraph | null> {
  const sb = await createClient();
  const { data: items } = await sb.from("shipment_item").select("finished_lot_id").eq("shipment_id", shipmentId);
  if (!items?.length) return null;
  const graphs = (await Promise.all(items.map((i) => traceBackward(i.finished_lot_id, true)))).filter(Boolean) as TraceGraph[];
  const b = new Builder();
  for (const g of graphs) { g.nodes.forEach((n) => b.node({ ...n, focus: n.id === `sh:${shipmentId}` })); g.edges.forEach((e) => b.edge(e.from, e.to, e.label, e.tainted)); g.events.forEach((e) => b.event(e)); }
  return b.out("backward", "Shipment trace", "Every lot on this truck, back to its farms");
}

export async function searchTrace(q: string) {
  const sb = await createClient();
  const { data } = await sb.rpc("trace_search", { p_query: q });
  return (data ?? []) as { kind: string; id: string; code: string; label: string }[];
}

export async function traceFor(type: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  switch (type) {
    case "ingredient_lot": return traceForward(id);
    case "finished_lot": return traceBackward(id);
    case "production_batch": return traceBatch(id);
    case "shipment": return traceShipment(id);
    default: return null;
  }
}

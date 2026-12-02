"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Loader2, Plus, Trash2, Truck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { selectClass } from "@/components/forms/form-dialog";
import { changeShipmentStatus, createShipmentFefo, dispatchShipment } from "@/features/operations/actions";
import { shipmentSchema } from "@/features/operations/schemas";
import { fmtInt } from "@/lib/format";

type Wh = { id: string; name: string; storage_type: string };
type Stock = { warehouse_id: string; product_id: string; product: string; units: number };
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);

export function CreateShipmentButton({ warehouses, retailers, stock }: { warehouses: Wh[]; retailers: { id: string; name: string }[]; stock: Stock[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [wh, setWh] = useState(warehouses[0]?.id ?? "");
  const cold = warehouses.find((w) => w.id === wh)?.storage_type !== "ambient";
  const [f, setF] = useState(() => ({
    retailer_id: "", carrier: "Vardhan Roadways", vehicle_no: "",
    planned_dispatch_at: local(new Date(Date.now() + 3600e3)), expected_arrival_at: local(new Date(Date.now() + 13 * 3600e3)),
    min_temp_c: "2", max_temp_c: "8",
  }));
  const [lines, setLines] = useState([{ key: 1, product_id: "", units: "" }]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const available = useMemo(() => stock.filter((s) => s.warehouse_id === wh), [stock, wh]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = { ...f, origin_warehouse_id: wh, is_refrigerated: cold,
      min_temp_c: cold ? f.min_temp_c : "", max_temp_c: cold ? f.max_temp_c : "",
      lines: lines.filter((l) => l.product_id || l.units).map(({ product_id, units }) => ({ product_id, units })) };
    const p = shipmentSchema.safeParse(values);
    if (!p.success) { setErrors(Object.fromEntries(p.error.issues.map((i) => [i.path.join("."), i.message]))); return; }
    setErrors({});
    start(async () => {
      const r = await createShipmentFefo(values as unknown as Record<string, unknown>);
      if (!r.ok) { setErrors({ form: r.message }); return; }
      toast.success(r.message); setOpen(false);
      const id = (r.data as { id?: string } | undefined)?.id;
      if (id) router.push(`/app/shipments/${id}`); else router.refresh();
    });
  };
  const field = (name: keyof typeof f, label: string, type = "text") => (
    <div className="grid gap-1.5">
      <Label htmlFor={`s-${name}`}>{label}</Label>
      <Input id={`s-${name}`} type={type} className="h-9" value={f[name]} aria-invalid={!!errors[name]}
             onChange={(e) => setF((x) => ({ ...x, [name]: e.target.value }))} />
      {errors[name] && <p className="text-xs text-destructive">{errors[name]}</p>}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}><Plus data-icon="inline-start" />Plan shipment</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl font-normal">Plan a shipment</DialogTitle>
          <DialogDescription>Choose products and quantities; the database allocates the earliest-expiring saleable lots (FEFO). Stock is deducted only on dispatch.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="s-wh">From warehouse</Label>
              <select id="s-wh" className={selectClass} value={wh} onChange={(e) => { setWh(e.target.value); setLines([{ key: Date.now(), product_id: "", units: "" }]); }}>
                {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="s-ret">To retailer</Label>
              <select id="s-ret" className={selectClass} value={f.retailer_id} aria-invalid={!!errors.retailer_id}
                      onChange={(e) => setF((x) => ({ ...x, retailer_id: e.target.value }))}>
                <option value="">Select…</option>
                {retailers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </select>
              {errors.retailer_id && <p className="text-xs text-destructive">{errors.retailer_id}</p>}
            </div>
            {field("carrier", "Carrier")}
            {field("vehicle_no", "Vehicle number")}
            {field("planned_dispatch_at", "Planned dispatch", "datetime-local")}
            {field("expected_arrival_at", "Expected arrival", "datetime-local")}
            {cold && <>{field("min_temp_c", "Min temp (°C)", "number")}{field("max_temp_c", "Max temp (°C)", "number")}</>}
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-sm font-medium">Products</legend>
            {available.length === 0 && <p className="text-sm text-muted-foreground">No saleable stock in this warehouse.</p>}
            {lines.map((l, idx) => {
              const max = available.find((a) => a.product_id === l.product_id)?.units;
              return (
                <div key={l.key} className="grid grid-cols-[1fr_120px_36px] items-start gap-2">
                  <select aria-label={`Product ${idx + 1}`} className={selectClass} value={l.product_id}
                          onChange={(e) => setLines((ls) => ls.map((x) => x.key === l.key ? { ...x, product_id: e.target.value } : x))}>
                    <option value="">Choose a product…</option>
                    {available.map((a) => <option key={a.product_id} value={a.product_id}>{a.product} · {fmtInt(a.units)} saleable</option>)}
                  </select>
                  <Input aria-label={`Units ${idx + 1}`} type="number" className="h-9" placeholder={max ? `≤ ${max}` : "units"} value={l.units}
                         onChange={(e) => setLines((ls) => ls.map((x) => x.key === l.key ? { ...x, units: e.target.value } : x))} />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Remove product ${idx + 1}`} disabled={lines.length === 1}
                          onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}><Trash2 /></Button>
                </div>
              );
            })}
            {(errors.lines || errors["lines.0.product_id"] || errors["lines.0.units"]) &&
              <p className="text-xs text-destructive">{errors.lines ?? errors["lines.0.product_id"] ?? errors["lines.0.units"]}</p>}
            <div><Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), product_id: "", units: "" }])}>
              <Plus data-icon="inline-start" />Add product</Button></div>
          </fieldset>
          {errors.form && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
          <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Plan shipment</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ShipmentStatusActions({ id, code, status }: { id: string; code: string; status: string }) {
  if (status === "planned") return (
    <div className="flex gap-2">
      <ConfirmAction trigger={<><Truck data-icon="inline-start" />Dispatch</>} triggerVariant="default" title={`Dispatch ${code}?`} confirmLabel="Dispatch now"
                     description="Deducts every lot on this shipment from warehouse stock in one transaction. It fails as a whole if any lot is held, quarantined, recalled, expired or short."
                     action={() => dispatchShipment(id)} />
      <ConfirmAction trigger={<><XCircle data-icon="inline-start" />Cancel</>} title={`Cancel ${code}?`} confirmLabel="Cancel shipment" variant="destructive"
                     description="The plan is kept for the record; no stock has moved yet." action={() => changeShipmentStatus(id, "cancelled")} />
    </div>
  );
  if (status === "in_transit" || status === "delayed") return (
    <div className="flex gap-2">
      <ConfirmAction trigger={<><CheckCircle2 data-icon="inline-start" />Record delivery</>} triggerVariant="default" title={`Mark ${code} delivered?`}
                     confirmLabel="Confirm delivery" description="Records the delivery time as now." action={() => changeShipmentStatus(id, "delivered")} />
      {status === "in_transit" && (
        <ConfirmAction trigger={<><Clock data-icon="inline-start" />Report delay</>} title={`Report ${code} as delayed?`} confirmLabel="Mark delayed"
                       description="Flags the shipment on dashboards until it is delivered." action={() => changeShipmentStatus(id, "delayed")} />
      )}
    </div>
  );
  return null;
}

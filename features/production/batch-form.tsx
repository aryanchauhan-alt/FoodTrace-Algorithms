"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Factory, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { selectClass } from "@/components/forms/form-dialog";
import { createBatch } from "@/features/operations/actions";
import { batchSchema } from "@/features/operations/schemas";
import { fmtDate, fmtNum } from "@/lib/format";

type Lot = { id: string; lot_code: string; factory_id: string; expiry_date: string; ingredient: string; unit: string; remaining: number };
type Opt = { id: string; name: string };
type Line = { key: number; ingredient_lot_id: string; quantity: string };

export function CreateBatchButton({ factories, products, lots, defaultFactoryId }: {
  factories: Opt[]; products: Opt[]; lots: Lot[]; defaultFactoryId?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [factoryId, setFactoryId] = useState(defaultFactoryId ?? factories[0]?.id ?? "");
  const [productId, setProductId] = useState("");
  const [planned, setPlanned] = useState("1000");
  const [supervisor, setSupervisor] = useState("");
  const [lineNo, setLineNo] = useState("1");
  const [lines, setLines] = useState<Line[]>([{ key: 1, ingredient_lot_id: "", quantity: "" }]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const factoryLots = useMemo(() => lots.filter((l) => l.factory_id === factoryId), [lots, factoryId]);
  const byId = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      factory_id: factoryId, product_id: productId, planned_units: planned, supervisor_name: supervisor, line_no: lineNo,
      inputs: lines.filter((l) => l.ingredient_lot_id || l.quantity).map((l) => ({ ingredient_lot_id: l.ingredient_lot_id, quantity: l.quantity })),
    };
    const parsed = batchSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [i.path.join("."), i.message])));
      return;
    }
    setErrors({});
    start(async () => {
      const r = await createBatch(parsed.data as unknown as Record<string, unknown>);
      if (!r.ok) { setErrors({ form: r.message }); return; }
      toast.success(r.message);
      setOpen(false);
      const id = (r.data as { id?: string } | undefined)?.id;
      if (id) router.push(`/app/production/${id}`); else router.refresh();
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}><Plus data-icon="inline-start" />New production batch</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl font-normal">New production batch</DialogTitle>
          <DialogDescription>
            Creates the batch and consumes every ingredient lot in a single transaction. If any lot is short, expired,
            quarantined or from another factory, nothing is saved.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="b-factory">Factory</Label>
              <select id="b-factory" className={selectClass} value={factoryId}
                      onChange={(e) => { setFactoryId(e.target.value); setLines([{ key: Date.now(), ingredient_lot_id: "", quantity: "" }]); }}>
                {factories.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="b-product">Product</Label>
              <select id="b-product" className={selectClass} value={productId} onChange={(e) => setProductId(e.target.value)} aria-invalid={!!errors.product_id}>
                <option value="">Select…</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              {errors.product_id && <p className="text-xs text-destructive">{errors.product_id}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="b-planned">Planned units</Label>
              <Input id="b-planned" type="number" className="h-9" value={planned} onChange={(e) => setPlanned(e.target.value)} aria-invalid={!!errors.planned_units} />
              {errors.planned_units && <p className="text-xs text-destructive">{errors.planned_units}</p>}
            </div>
            <div className="grid grid-cols-[1fr_88px] gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="b-sup">Supervisor</Label>
                <Input id="b-sup" className="h-9" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} aria-invalid={!!errors.supervisor_name} />
                {errors.supervisor_name && <p className="text-xs text-destructive">{errors.supervisor_name}</p>}
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="b-line">Line</Label>
                <Input id="b-line" type="number" min={1} max={20} className="h-9" value={lineNo} onChange={(e) => setLineNo(e.target.value)} />
              </div>
            </div>
          </div>

          <fieldset className="grid gap-2">
            <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
              <span className="flex items-center gap-1.5"><Factory className="size-4 text-muted-foreground" aria-hidden="true" />Ingredient inputs</span>
              <span className="text-xs font-normal text-muted-foreground">{factoryLots.length} usable lots at this factory</span>
            </legend>
            <AnimatePresence initial={false}>
              {lines.map((line, idx) => {
                const lot = byId.get(line.ingredient_lot_id);
                return (
                  <motion.div key={line.key} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                              className="grid grid-cols-[1fr_120px_36px] items-start gap-2">
                    <div>
                      <select aria-label={`Ingredient lot ${idx + 1}`} className={selectClass} value={line.ingredient_lot_id}
                              aria-invalid={!!errors[`inputs.${idx}.ingredient_lot_id`]}
                              onChange={(e) => setLines((ls) => ls.map((l) => l.key === line.key ? { ...l, ingredient_lot_id: e.target.value } : l))}>
                        <option value="">Choose a lot…</option>
                        {factoryLots.map((l) => (
                          <option key={l.id} value={l.id}>{l.ingredient} · {l.lot_code} · {fmtNum(l.remaining)} {l.unit} left · exp {fmtDate(l.expiry_date)}</option>
                        ))}
                      </select>
                      {lot && <p className="mt-1 text-xs text-muted-foreground">Max {fmtNum(lot.remaining)} {lot.unit}</p>}
                    </div>
                    <Input aria-label={`Quantity ${idx + 1}`} type="number" step="0.001" placeholder={lot?.unit ?? "qty"} className="h-9"
                           value={line.quantity} aria-invalid={!!errors[`inputs.${idx}.quantity`]}
                           onChange={(e) => setLines((ls) => ls.map((l) => l.key === line.key ? { ...l, quantity: e.target.value } : l))} />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove input ${idx + 1}`} disabled={lines.length === 1}
                            onClick={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}><Trash2 /></Button>
                  </motion.div>
                );
              })}
            </AnimatePresence>
            {errors.inputs && <p className="text-xs text-destructive">{errors.inputs}</p>}
            <div>
              <Button type="button" variant="outline" size="sm" onClick={() => setLines((ls) => [...ls, { key: Date.now(), ingredient_lot_id: "", quantity: "" }])}>
                <Plus data-icon="inline-start" />Add input
              </Button>
            </div>
          </fieldset>

          {errors.form && <p role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Create batch</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

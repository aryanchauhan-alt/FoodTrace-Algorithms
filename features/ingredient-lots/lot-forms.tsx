"use client";

import { PackageCheck, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { FormDialog } from "@/components/forms/form-dialog";
import { orderIngredientLot, receiveIngredientLot } from "@/features/operations/actions";
import { ingredientLotOrderSchema, receiveLotSchema } from "@/features/operations/schemas";

type Opt = { id: string; name: string };

export function OrderLotButton({ ingredients, suppliers, farms, factories, lockedSupplierId }: {
  ingredients: Opt[]; suppliers: Opt[]; farms: Opt[]; factories: Opt[]; lockedSupplierId?: string;
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const o = (xs: Opt[]) => xs.map((x) => ({ value: x.id, label: x.name }));
  return (
    <FormDialog trigger={<><Plus data-icon="inline-start" />Order ingredient lot</>} title="New ingredient lot"
                description="Creates a pending lot. The receiving factory records receipt and the accept/reject decision."
                schema={ingredientLotOrderSchema} submitLabel="Create lot"
                defaultValues={{ supplier_id: lockedSupplierId ?? "", harvest_date: today, promised_date: today, unit_cost: 0 }}
                fields={[
                  { name: "ingredient_id", label: "Ingredient", type: "select", options: o(ingredients), required: true },
                  { name: "supplier_id", label: "Supplier", type: "select", options: o(lockedSupplierId ? suppliers.filter((s) => s.id === lockedSupplierId) : suppliers), required: true },
                  { name: "farm_id", label: "Farm of origin", type: "select", options: o(farms), required: true },
                  { name: "factory_id", label: "Deliver to factory", type: "select", options: o(factories), required: true },
                  { name: "harvest_date", label: "Harvest date", type: "date", required: true },
                  { name: "promised_date", label: "Promised delivery", type: "date", required: true },
                  { name: "expiry_date", label: "Expiry date", type: "date", required: true },
                  { name: "quantity_ordered", label: "Quantity ordered", type: "number", step: "0.001", required: true },
                  { name: "unit_cost", label: "Unit cost (₹)", type: "number", step: "0.01", required: true },
                ]}
                action={orderIngredientLot}
                onDone={(r) => { const id = r.ok ? (r.data as { id?: string } | undefined)?.id : undefined; if (id) router.push(`/app/ingredient-lots/${id}`); }} />
  );
}

export function ReceiveLotButton({ lotId, ordered, unit }: { lotId: string; ordered: number; unit: string }) {
  return (
    <FormDialog trigger={<><PackageCheck data-icon="inline-start" />Record receipt</>} title="Goods-in inspection"
                description={`Ordered ${ordered} ${unit}. Rejected lots can never be consumed by production.`}
                schema={receiveLotSchema} submitLabel="Record receipt"
                defaultValues={{ received_date: new Date().toISOString().slice(0, 10), quantity_received: ordered, decision: "accept" }}
                fields={[
                  { name: "received_date", label: "Received on", type: "date", required: true },
                  { name: "quantity_received", label: `Quantity received (${unit})`, type: "number", step: "0.001", required: true },
                  { name: "decision", label: "Decision", type: "select", required: true, full: true,
                    options: [{ value: "accept", label: "Accept into stock" }, { value: "reject", label: "Reject at gate" }] },
                ]}
                action={(v) => receiveIngredientLot(lotId, v)} />
  );
}

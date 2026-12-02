"use client";

import { ArrowLeftRight, ShieldOff, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { FormDialog } from "@/components/forms/form-dialog";
import { adjustStock, setStockStatus, transferStock } from "@/features/operations/actions";
import { adjustSchema, transferSchema } from "@/features/operations/schemas";

export function StockRowActions({
  inventoryId, lotId, lotCode, warehouseId, onHand, status, warehouses,
}: {
  inventoryId: string; lotId: string; lotCode: string; warehouseId: string; onHand: number;
  status: "available" | "quarantined" | "hold"; warehouses: { id: string; name: string }[];
}) {
  return (
    <div className="flex justify-end gap-1">
      <FormDialog trigger={<><SlidersHorizontal aria-hidden="true" /><span className="sr-only">{`Adjust ${lotCode}`}</span></>} triggerVariant="ghost" triggerSize="sm"
                  title={`Adjust stock · ${lotCode}`} description={`${onHand} units on hand. Every change is recorded in the movement ledger.`}
                  schema={adjustSchema} defaultValues={{ kind: "adjustment" }} submitLabel="Record movement"
                  fields={[
                    { name: "kind", label: "Movement", type: "select", required: true,
                      options: [{ value: "adjustment", label: "Stock-count adjustment (±)" }, { value: "damage", label: "Damage write-off (−)" }] },
                    { name: "delta", label: "Units (+ or −)", type: "number", step: "1", required: true, hint: "Write-offs are always deducted" },
                    { name: "reason", label: "Reason", full: true, required: true, placeholder: "e.g. Cycle count variance, crushed cartons" },
                  ]}
                  action={(v) => adjustStock(inventoryId, v)} />
      {status === "available" && (
        <FormDialog trigger={<><ArrowLeftRight aria-hidden="true" /><span className="sr-only">{`Transfer ${lotCode}`}</span></>} triggerVariant="ghost" triggerSize="sm"
                    title={`Transfer · ${lotCode}`} description="Moves stock between warehouses as one transaction (both stock rows are locked)."
                    schema={transferSchema} submitLabel="Transfer" defaultValues={{ reason: "Stock rebalancing" }}
                    fields={[
                      { name: "to_warehouse_id", label: "Destination", type: "select", required: true, options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
                      { name: "units", label: "Units", type: "number", max: onHand, required: true, hint: `Up to ${onHand}` },
                      { name: "reason", label: "Reason", full: true, required: true },
                    ]}
                    action={(v) => transferStock(lotId, warehouseId, v)} />
      )}
      {status === "available" ? (
        <ConfirmAction trigger={<><ShieldOff aria-hidden="true" /><span className="sr-only">{`Quarantine ${lotCode}`}</span></>} triggerVariant="ghost" triggerSize="sm" variant="destructive"
                       title={`Quarantine ${lotCode}?`} confirmLabel="Quarantine stock"
                       description="Quarantined stock cannot be dispatched or transferred until it is made available again."
                       action={() => setStockStatus(inventoryId, "quarantined")} />
      ) : (
        <ConfirmAction trigger={<><ShieldCheck aria-hidden="true" /><span className="sr-only">{`Make ${lotCode} available`}</span></>} triggerVariant="ghost" triggerSize="sm"
                       title={`Make ${lotCode} available?`} confirmLabel="Make available"
                       description="Stock becomes dispatchable again only if the lot itself is released and unexpired — the database still blocks recalled, held or expired lots."
                       action={() => setStockStatus(inventoryId, "available")} />
      )}
    </div>
  );
}

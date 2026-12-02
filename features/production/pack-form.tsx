"use client";

import { PackagePlus } from "lucide-react";
import { FormDialog } from "@/components/forms/form-dialog";
import { packFinishedLot } from "@/features/operations/actions";
import { finishedLotSchema } from "@/features/operations/schemas";

export function PackLotButton({ batchId, warehouses, suggestedUnits }: {
  batchId: string; warehouses: { id: string; name: string }[]; suggestedUnits: number;
}) {
  return (
    <FormDialog trigger={<><PackagePlus data-icon="inline-start" />Pack finished lot</>} title="Pack a finished lot"
                description="Creates the lot (with its QR token), receives it into the chosen warehouse through the stock ledger and completes the batch — atomically."
                schema={finishedLotSchema} submitLabel="Pack and receive"
                defaultValues={{ quantity_units: suggestedUnits > 0 ? suggestedUnits : "", packaged_on: new Date().toISOString().slice(0, 10) }}
                fields={[
                  { name: "quantity_units", label: "Units packed", type: "number", required: true },
                  { name: "warehouse_id", label: "Receive into", type: "select", required: true, options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
                  { name: "packaged_on", label: "Packed on", type: "date", required: true },
                  { name: "expiry_date", label: "Expiry (optional)", type: "date", hint: "Defaults to packing date + product shelf life" },
                ]}
                action={(v) => packFinishedLot(batchId, v)} />
  );
}

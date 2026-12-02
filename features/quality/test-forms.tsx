"use client";

import { FlaskConical, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { FormDialog } from "@/components/forms/form-dialog";
import { recordQualityTest, releaseFinishedLot } from "@/features/operations/actions";
import { qualityTestSchema } from "@/features/operations/schemas";

const TYPES = ["microbial", "chemical", "allergen", "physical", "sensory", "moisture", "temperature"];

/* The form picks one combined "subject" (ingredient_lot:<id> or finished_lot:<id>) and maps it for the server schema. */
const subjectRe = /^(ingredient_lot|finished_lot):([0-9a-f-]{36})$/;
const formSchema = z.object({ subject: z.string().regex(subjectRe, "Choose the lot that was tested") }).loose();

export function RecordTestButton({ ingredientLots, finishedLots, subject, inspector }: {
  ingredientLots: { value: string; label: string }[]; finishedLots: { value: string; label: string }[];
  subject?: string; inspector?: string;
}) {
  const router = useRouter();
  const [now] = useState(() => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); });
  return (
    <FormDialog trigger={<><FlaskConical data-icon="inline-start" />Record inspection</>} title="Record a quality inspection"
                description="With a measured value and limits, the database derives pass/fail. A failure automatically puts the lot on hold."
                schema={formSchema} submitLabel="Save result"
                defaultValues={{ subject: subject ?? "", tested_at: now, inspector_name: inspector ?? "", lab_name: "FoodTrace QA Lab – Central", manual_result: "" }}
                fields={[
                  { name: "subject", label: "Lot tested", type: "select", full: true, required: true,
                    options: [
                      ...ingredientLots.map((o) => ({ value: `ingredient_lot:${o.value}`, label: `Ingredient · ${o.label}` })),
                      ...finishedLots.map((o) => ({ value: `finished_lot:${o.value}`, label: `Finished · ${o.label}` })),
                    ] },
                  { name: "test_type", label: "Test type", type: "select", required: true, options: TYPES.map((t) => ({ value: t, label: t[0].toUpperCase() + t.slice(1) })) },
                  { name: "parameter", label: "Parameter", required: true, placeholder: "e.g. Lead (Pb)" },
                  { name: "measured_value", label: "Measured value", type: "number", step: "any" },
                  { name: "unit", label: "Unit", placeholder: "mg/kg" },
                  { name: "lower_limit", label: "Lower limit", type: "number", step: "any" },
                  { name: "upper_limit", label: "Upper limit", type: "number", step: "any" },
                  { name: "manual_result", label: "Result (if not measured)", type: "select", hint: "Leave empty to derive from limits",
                    options: [{ value: "pending", label: "Pending" }, { value: "pass", label: "Pass" }, { value: "fail", label: "Fail" }] },
                  { name: "tested_at", label: "Tested at", type: "datetime-local", required: true },
                  { name: "lab_name", label: "Laboratory", required: true },
                  { name: "inspector_name", label: "Inspector", required: true },
                  { name: "notes", label: "Notes", type: "textarea" },
                ]}
                action={async (v) => {
                  const m = String(v.subject).match(subjectRe)!;
                  const mapped = { ...v, subject_type: m[1], subject_id: m[2] };
                  const check = qualityTestSchema.safeParse(mapped);
                  if (!check.success) {
                    return { ok: false, message: check.error.issues[0]?.message ?? "Invalid input",
                             fieldErrors: Object.fromEntries(check.error.issues.map((i) => [String(i.path[0]), i.message])) };
                  }
                  return recordQualityTest(mapped);
                }}
                onDone={(r) => { const id = r.ok ? (r.data as { id?: string } | undefined)?.id : undefined; if (id) router.push(`/app/quality/${id}`); }} />
  );
}

export function ReleaseLotButton({ lotId, lotCode }: { lotId: string; lotCode: string }) {
  return (
    <ConfirmAction trigger={<><ShieldCheck data-icon="inline-start" />Release lot</>} title={`Release ${lotCode}?`} confirmLabel="Release to stock"
                   description="Allowed only when a passing re-test is newer than the latest failure. Held stock becomes saleable again."
                   action={() => releaseFinishedLot(lotId)} />
  );
}

"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { FormDialog } from "@/components/forms/form-dialog";
import { deleteMaster, saveMaster } from "@/features/master/actions";
import { MASTER, type MasterKey } from "@/features/master/config";

export function CreateMasterButton({ entity, defaults, todayFields = [] }: { entity: MasterKey; defaults?: Record<string, unknown>; todayFields?: string[] }) {
  const cfg = MASTER[entity];
  const router = useRouter();
  // dates are computed on the client so the page shell stays prerenderable
  const [initial] = useState(() => ({ ...defaults, ...Object.fromEntries(todayFields.map((f) => [f, new Date().toISOString().slice(0, 10)])) }));
  return (
    <FormDialog trigger={<><Plus data-icon="inline-start" />New {cfg.label.toLowerCase()}</>} title={`New ${cfg.label.toLowerCase()}`}
                schema={cfg.schema} fields={[...cfg.fields]} defaultValues={initial} submitLabel="Create"
                action={(v) => saveMaster(entity, null, v)}
                onDone={(r) => { const id = (r.ok && (r.data as { id?: string } | undefined)?.id); if (id && entity !== "factory") router.push(`${cfg.path}/${id}`); }} />
  );
}

export function EditMasterButton({ entity, id, values }: { entity: MasterKey; id: string; values: Record<string, unknown> }) {
  const cfg = MASTER[entity];
  return (
    <FormDialog trigger={<><Pencil data-icon="inline-start" />Edit</>} triggerVariant="outline" title={`Edit ${cfg.label.toLowerCase()}`}
                schema={cfg.schema} fields={[...cfg.fields]} defaultValues={values} action={(v) => saveMaster(entity, id, v)} />
  );
}

export function DeleteMasterButton({ entity, id, name }: { entity: MasterKey; id: string; name: string }) {
  const cfg = MASTER[entity];
  return (
    <ConfirmAction trigger={<><Trash2 data-icon="inline-start" />Delete</>} triggerVariant="ghost" variant="destructive"
                   title={`Delete ${name}?`} confirmLabel="Delete permanently" redirectTo={cfg.path}
                   description={`This permanently removes the ${cfg.label.toLowerCase()}. Records with traceability history are protected by the database and cannot be deleted.`}
                   action={() => deleteMaster(entity, id)} />
  );
}

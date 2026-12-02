import { Suspense } from "react";
import { IfRole } from "@/components/app-shell/if-role";
import { DeleteMasterButton, EditMasterButton } from "@/features/master/master-form";
import type { MasterKey } from "@/features/master/config";
import { MASTER } from "@/features/master/config";

/** Edit/Delete controls for super admins, pre-filled with only the editable columns. */
export function MasterActions({ entity, record, name }: { entity: MasterKey; record: Record<string, unknown> & { id: string }; name: string }) {
  const values = Object.fromEntries(MASTER[entity].fields.map((f) => [f.name, record[f.name] ?? (f.type === "checkbox" ? false : "")]));
  return (
    <Suspense fallback={null}>
      <IfRole roles={["super_admin"]}>
        <EditMasterButton entity={entity} id={record.id} values={values} />
        <DeleteMasterButton entity={entity} id={record.id} name={name} />
      </IfRole>
    </Suspense>
  );
}

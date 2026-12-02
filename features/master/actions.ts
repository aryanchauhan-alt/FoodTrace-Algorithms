"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, zodFieldErrors, type ActionResult } from "@/lib/action-result";
import { isMasterKey, MASTER } from "@/features/master/config";

/** Create or update master data. Runs as the signed-in user: RLS allows only super admins to write. */
export async function saveMaster(entity: string, id: string | null, values: Record<string, unknown>): Promise<ActionResult<{ id: string }>> {
  if (!isMasterKey(entity)) return { ok: false, message: "Unknown record type." };
  const cfg = MASTER[entity];
  const parsed = cfg.schema.safeParse(values);
  if (!parsed.success) return { ok: false, message: "Please fix the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues) };

  const supabase = await createClient();
  const table = supabase.from(cfg.table);
  const row = parsed.data as never;
  const { data, error } = id
    ? await table.update(row).eq("id", id).select("id").single()
    : await table.insert(row).select("id").single();
  if (error) return dbError(error);
  revalidatePath(cfg.path, "layout");
  return { ok: true, message: `${cfg.label} ${id ? "updated" : "created"}.`, data: { id: (data as { id: string }).id } };
}

export async function deleteMaster(entity: string, id: string): Promise<ActionResult> {
  if (!isMasterKey(entity)) return { ok: false, message: "Unknown record type." };
  const cfg = MASTER[entity];
  const supabase = await createClient();
  const { error, count } = await supabase.from(cfg.table).delete({ count: "exact" }).eq("id", id);
  if (error) {
    return error.code === "23503"
      ? { ok: false, message: `This ${cfg.label.toLowerCase()} has traceability history and cannot be deleted. Deactivate it instead.` }
      : dbError(error);
  }
  if (!count) return { ok: false, message: "You don't have permission to delete this record." };
  revalidatePath(cfg.path, "layout");
  return { ok: true, message: `${cfg.label} deleted.` };
}

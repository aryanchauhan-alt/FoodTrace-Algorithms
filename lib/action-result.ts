import type { PostgrestError } from "@supabase/supabase-js";

export type ActionResult<T = undefined> =
  | { ok: true; message: string; data?: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string> };

/** Turns database errors into messages a user can act on. Constraint names stay out of the UI. */
export function dbError(error: PostgrestError | { message: string; code?: string } | null): ActionResult<never> {
  const code = error?.code;
  const msg = error?.message ?? "Unknown error";
  if (code === "42501") return { ok: false, message: "You don't have permission to do that with your current role." };
  if (code === "23505") return { ok: false, message: "That code or identifier is already in use." };
  if (code === "23503") return { ok: false, message: "This record is referenced by other records and can't be removed or linked that way." };
  if (code === "23514" || code === "P0001" || code === "P0002") {
    // our PL/pgSQL functions raise readable messages; table CHECK violations do not
    return { ok: false, message: msg.includes("violates check constraint") ? "Some values are outside the allowed range." : msg };
  }
  if (code === "PGRST116") return { ok: false, message: "Record not found, or not visible to your role." };
  return { ok: false, message: msg };
}

export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const out: Record<string, string> = {};
  for (const i of issues) out[String(i.path[0])] ??= i.message;
  return out;
}

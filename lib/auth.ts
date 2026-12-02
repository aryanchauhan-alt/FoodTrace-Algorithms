import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { AppRole } from "@/lib/roles";

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  role: AppRole;
  organisation: { kind: "supplier" | "factory" | "warehouse" | "retailer"; name: string; code: string } | null;
};

/**
 * Data Access Layer: the single place that resolves the signed-in user and their role.
 * Memoised per request. Reads cookies → call only inside <Suspense> or request handlers.
 * The role shown here drives UI only; the database enforces access through RLS.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const { data: profile } = await supabase
    .from("profile")
    .select(
      "id, full_name, role, supplier:supplier_id(name, supplier_code), factory:factory_id(name, factory_code), warehouse:warehouse_id(name, warehouse_code), retailer:retailer_id(name, retailer_code)",
    )
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return null;

  const organisation = profile.supplier
    ? { kind: "supplier" as const, name: profile.supplier.name, code: profile.supplier.supplier_code }
    : profile.factory
      ? { kind: "factory" as const, name: profile.factory.name, code: profile.factory.factory_code }
      : profile.warehouse
        ? { kind: "warehouse" as const, name: profile.warehouse.name, code: profile.warehouse.warehouse_code }
        : profile.retailer
          ? { kind: "retailer" as const, name: profile.retailer.name, code: profile.retailer.retailer_code }
          : null;

  return {
    id: profile.id,
    email: String(claims?.claims?.email ?? ""),
    fullName: profile.full_name,
    role: profile.role,
    organisation,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

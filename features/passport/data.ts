import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export type Passport = {
  lot_code: string; product_name: string; category: string; sku: string; net_quantity: number; net_unit: string;
  description: string; manufactured_at: string; manufactured_city: string; production_date: string; expiry_date: string;
  is_expired: boolean; quality_status: "certified" | "failed" | "pending";
  ingredient_origins: { ingredient: string; district: string; state: string; certification: string }[];
  allergens: string[];
  timeline: { stage: string; date: string | null }[];
  recall: { recall_code: string; title: string; severity: string; status: string; since: string } | null;
  status: "safe" | "recalled" | "under_review" | "expired";
};

/** Public passport via the restricted SECURITY DEFINER function (no supplier, cost, stock or customer data). */
export async function getPassport(token: string): Promise<Passport | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag(`passport:${token}`);
  if (!/^[0-9a-f-]{36}$/i.test(token)) return null;
  const { data, error } = await createPublicClient().rpc("verify_product", { p_qr_token: token });
  if (error || !data) return null;
  return data as unknown as Passport;
}

export async function getSamplePassports() {
  "use cache";
  cacheLife("minutes");
  const { data } = await createPublicClient().rpc("public_sample_passports");
  return (data ?? {}) as { safe?: { token: string; product: string } | null; recalled?: { token: string; product: string } | null };
}

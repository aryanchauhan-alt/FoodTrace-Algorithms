import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { supabaseEnv } from "@/lib/env";

/**
 * Cookie-less client for PUBLIC data only (anon role). It can call nothing but the
 * SECURITY DEFINER functions granted to anon (public_stats, public_network, verify_product).
 * Because it does not read the request, its results can be cached with "use cache".
 */
export function createPublicClient() {
  const { url, key } = supabaseEnv();
  return createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

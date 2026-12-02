/**
 * Signs in as each demo account with the PUBLISHABLE key (exactly like the browser does) and reports what
 * row-level security lets that role see. Never prints credentials.   pnpm demo:verify
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

const emails = ["admin", "inspector", "manufacturer", "warehouse", "supplier", "retailer"].map((r) => `${r}@foodtrace.test`);

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;
  const password = process.env.DEMO_USER_PASSWORD;
  if (!password) throw new Error("DEMO_USER_PASSWORD missing — run pnpm demo:users first");
  let failures = 0;
  for (const email of emails) {
    const sb = createClient<Database>(url, key, { auth: { persistSession: false } });
    const { data: auth, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { console.log(`✗ ${email}: ${error.message}`); failures++; continue; }
    const [{ data: p }, { data: m }, { count: inv }, { count: audit }] = await Promise.all([
      sb.from("profile").select("role").eq("id", auth.user!.id).single(),
      sb.from("v_dashboard_metrics").select("ingredient_lots, finished_lots, units_in_inventory").single(),
      sb.from("inventory").select("id", { count: "exact", head: true }),
      sb.from("audit_log").select("id", { count: "exact", head: true }),
    ]);
    console.log(`✓ ${email.padEnd(28)} role=${String(p?.role).padEnd(18)} ingredient_lots=${String(m?.ingredient_lots).padEnd(4)} finished_lots=${String(m?.finished_lots).padEnd(4)} inventory_rows=${String(inv).padEnd(4)} audit_rows=${audit}`);
    await sb.auth.signOut();
  }
  // anonymous visitor: tables closed, public functions open
  const anon = createClient<Database>(url, key, { auth: { persistSession: false } });
  const { error: anonTable } = await anon.from("farm").select("id").limit(1);
  const { data: stats } = await anon.rpc("public_stats");
  console.log(`${anonTable ? "✓" : "✗"} anonymous table read blocked (${anonTable?.code ?? "no error"}); public_stats farms=${(stats as { farms?: number } | null)?.farms}`);
  if (!anonTable) failures++;
  process.exit(failures ? 1 : 0);
}
main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });

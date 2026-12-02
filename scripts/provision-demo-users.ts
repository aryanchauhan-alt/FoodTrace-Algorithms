/**
 * Creates (or updates) one demo account per FoodTrace role in the HOSTED Supabase project and links each
 * to a seeded organisation. Uses the server-only secret key, so run it locally only:
 *
 *   pnpm demo:users
 *
 * Password: DEMO_USER_PASSWORD from .env.local. If it is not set, a strong random password is generated
 * and appended to .env.local (git-ignored) — it is never printed.
 * Idempotent: existing demo users keep their password; only their profile/role links are refreshed.
 */
import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../types/database";

type Role = Database["public"]["Enums"]["app_role"];
type Org = { table: "supplier" | "factory" | "warehouse" | "retailer"; codeColumn: string; code: string };

const DEMO: { email: string; fullName: string; role: Role; org?: Org }[] = [
  { email: "admin@foodtrace.test", fullName: "Ananya Rao", role: "super_admin" },
  { email: "inspector@foodtrace.test", fullName: "Dr. Meera Iyer", role: "quality_inspector" },
  { email: "manufacturer@foodtrace.test", fullName: "Kiran Mehta", role: "manufacturer",
    org: { table: "factory", codeColumn: "factory_code", code: "FAC-001" } },
  { email: "warehouse@foodtrace.test", fullName: "Sameer Joshi", role: "warehouse_manager",
    org: { table: "warehouse", codeColumn: "warehouse_code", code: "WH-001" } },
  { email: "supplier@foodtrace.test", fullName: "Imran Qureshi", role: "supplier",
    org: { table: "supplier", codeColumn: "supplier_code", code: "SUP-001" } },
  { email: "retailer@foodtrace.test", fullName: "Nisha Kapoor", role: "retailer",
    org: { table: "retailer", codeColumn: "retailer_code", code: "RET-001" } },
];

function required(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is missing from .env.local`);
  return v;
}

async function main() {
  const url = required("NEXT_PUBLIC_SUPABASE_URL");
  if (!/\.supabase\.co$/.test(new URL(url).hostname)) throw new Error("Refusing: not a Supabase Cloud URL");
  const admin = createClient<Database>(url, required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let password = process.env.DEMO_USER_PASSWORD;
  if (!password) {
    password = `Ft-${randomBytes(9).toString("base64url")}-9`;
    appendFileSync(".env.local", `\n# Shared password for the six demo accounts (scripts/provision-demo-users.ts)\nDEMO_USER_PASSWORD=${password}\n`);
    console.log("Generated DEMO_USER_PASSWORD and saved it to .env.local");
  }

  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;

  for (const d of DEMO) {
    let user = list.users.find((u) => u.email === d.email);
    if (!user) {
      const { data, error } = await admin.auth.admin.createUser({
        email: d.email, password, email_confirm: true, user_metadata: { full_name: d.fullName },
      });
      if (error) throw error;
      user = data.user;
    }

    const links = { supplier_id: null, factory_id: null, warehouse_id: null, retailer_id: null } as Record<string, string | null>;
    if (d.org) {
      const { data: row, error } = await admin.from(d.org.table).select("id").eq(d.org.codeColumn as never, d.org.code as never).single();
      if (error || !row) throw new Error(`Organisation ${d.org.code} not found — seed the database first (scripts/db-seed.sh)`);
      links[`${d.org.table}_id`] = (row as { id: string }).id;
    }
    const { error: profileError } = await admin.from("profile").upsert({ id: user.id, full_name: d.fullName, role: d.role, ...links });
    if (profileError) throw profileError;
    console.log(`✓ ${d.email.padEnd(30)} ${d.role}${d.org ? ` → ${d.org.code}` : ""}`);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});

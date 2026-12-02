import { getCurrentUser } from "@/lib/auth";
import type { AppRole } from "@/lib/roles";

/**
 * Renders children only for the given roles. A UX convenience — the database still enforces RLS,
 * so a hidden button is never the security boundary. Reads the session: place inside <Suspense>.
 */
export async function IfRole({ roles, children }: { roles: AppRole[]; children: React.ReactNode }) {
  const user = await getCurrentUser();
  return user && roles.includes(user.role) ? <>{children}</> : null;
}

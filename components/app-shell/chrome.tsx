import { requireUser } from "@/lib/auth";
import { navForRole } from "@/lib/navigation";
import { AppChrome } from "@/components/app-shell/app-chrome";

export async function Chrome() {
  const user = await requireUser();
  return <AppChrome user={user} groups={navForRole(user.role)} />;
}

export function ChromeSkeleton() {
  return (
    <>
      <aside aria-hidden="true" className="sticky top-0 hidden h-svh flex-col gap-3 border-r border-sidebar-border bg-sidebar p-5 lg:flex">
        <div className="h-7 w-32 rounded bg-muted" />
        <div className="mt-6 grid gap-2">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-8 rounded-lg bg-muted/70" />)}
        </div>
      </aside>
      <header aria-hidden="true" className="fixed inset-x-0 top-0 z-40 h-14 border-b border-border bg-background lg:hidden" />
    </>
  );
}

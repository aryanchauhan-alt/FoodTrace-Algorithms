"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SidebarNav } from "@/components/app-shell/sidebar-nav";
import { UserMenu } from "@/components/app-shell/user-menu";
import type { CurrentUser } from "@/lib/auth";
import type { NavGroup } from "@/lib/navigation";

function OrgBadge({ user }: { user: CurrentUser }) {
  if (!user.organisation) return null;
  return (
    <div className="mx-3 mt-4 shrink-0 rounded-lg border border-sidebar-border bg-card px-3 py-2">
      <p className="text-[0.68rem] uppercase tracking-[0.14em] text-muted-foreground">Organisation</p>
      <p className="truncate text-sm font-medium">{user.organisation.name}</p>
      <p className="font-mono text-xs text-muted-foreground">{user.organisation.code}</p>
    </div>
  );
}

const scrollNavCls =
  "min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-5 [scrollbar-width:thin] [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border";

/** Desktop sidebar + mobile top bar. Rendered inside a Suspense boundary because it depends on the session. */
export function AppChrome({ user, groups }: { user: CurrentUser; groups: NavGroup[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh max-h-dvh flex-col overflow-hidden border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="shrink-0 px-5 pt-6 pb-2"><Logo href="/app" /></div>
        <OrgBadge user={user} />
        <div className={scrollNavCls}><SidebarNav groups={groups} /></div>
        <div className="shrink-0 border-t border-sidebar-border p-2"><UserMenu user={user} /></div>
      </aside>

      <header className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur lg:hidden">
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open navigation" />}>
            <Menu />
          </SheetTrigger>
          <SheetContent side="left" className="flex h-dvh max-h-dvh w-72 flex-col gap-0 overflow-hidden bg-sidebar p-0">
            <SheetTitle className="sr-only">Navigation</SheetTitle>
            <div className="shrink-0 px-5 pt-6 pb-2"><Logo href="/app" /></div>
            <OrgBadge user={user} />
            <div className={scrollNavCls}><SidebarNav groups={groups} onNavigate={() => setOpen(false)} /></div>
            <div className="shrink-0 border-t border-sidebar-border p-2"><UserMenu user={user} /></div>
          </SheetContent>
        </Sheet>
        <Logo href="/app" />
        <div className="w-10"><UserMenu user={user} compact /></div>
      </header>
    </>
  );
}

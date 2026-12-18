"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  Boxes, ChevronDown, ClipboardCheck, Cpu, Factory, FlaskConical, LayoutDashboard, Leaf, Network, Package, Radar, ScanLine,
  Settings, ShieldAlert, Sparkles, Sprout, Store, Truck, Warehouse, Wheat, Box, Globe,
  type LucideIcon,
} from "lucide-react";
import type { NavGroup } from "@/lib/navigation";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  LayoutDashboard, Settings, Sprout, Leaf, Wheat, Boxes, Factory, Package, Box, ClipboardCheck,
  FlaskConical, Warehouse, Truck, Store, Network, ShieldAlert, Globe, Sparkles, ScanLine, Radar, Cpu,
};

export function isActive(pathname: string, href: string) {
  return href === "/app" ? pathname === "/app" : pathname === href || pathname.startsWith(href + "/");
}

function Group({ group, pathname, onNavigate }: { group: NavGroup; pathname: string; onNavigate?: () => void }) {
  const hasActive = group.items.some((i) => isActive(pathname, i.href));
  const [open, setOpen] = useState(!group.collapsed || hasActive);
  const shown = open || hasActive;
  return (
    <div>
      {group.collapsed ? (
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={shown}
                className="eyebrow mb-1.5 flex w-full items-center justify-between px-3 hover:text-foreground">
          {group.label} <ChevronDown className={cn("size-3.5 transition-transform", shown && "rotate-180")} />
        </button>
      ) : (
        <p className="eyebrow mb-1.5 px-3">{group.label}</p>
      )}
      {shown && (
        <ul className="grid gap-0.5">
          {group.items.map((item) => {
            const Icon = ICONS[item.icon] ?? LayoutDashboard;
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
                      className={cn("group relative flex h-9 items-center gap-2.5 rounded-full px-3 text-sm transition-colors",
                                    active ? "text-sidebar-primary-foreground" : "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground")}>
                  {active && (
                    <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-sidebar-primary shadow-[0_0_24px_-4px_var(--glow)]"
                                 transition={{ type: "spring", stiffness: 420, damping: 36 }} />
                  )}
                  <Icon className="relative size-4 shrink-0" aria-hidden="true" />
                  <span className="relative font-medium">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function SidebarNav({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Main" className="grid gap-6">
      {groups.map((g) => <Group key={g.label} group={g} pathname={pathname} onNavigate={onNavigate} />)}
    </nav>
  );
}

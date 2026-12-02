"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { key: "30d", label: "30 days" }, { key: "90d", label: "90 days" },
  { key: "180d", label: "6 months" }, { key: "365d", label: "12 months" },
];

export function RangeFilter() {
  const params = useSearchParams();
  const pathname = usePathname();
  const current = params.get("range") ?? "90d";
  return (
    <nav aria-label="Date range" className="inline-flex rounded-lg border border-border bg-card p-0.5">
      {OPTIONS.map((o) => {
        const active = o.key === current;
        return (
          <Link key={o.key} href={`${pathname}?range=${o.key}`} scroll={false} aria-current={active ? "true" : undefined}
                className={cn("relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground")}>
            {active && <motion.span layoutId="range-pill" className="absolute inset-0 rounded-md bg-primary"
                                    transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <span className="relative">{o.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

import Link from "next/link";
import { cn } from "@/lib/utils";

/** FoodTrace mark: a seed whose veins become a trace path. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn("size-7", className)}>
      <rect width="32" height="32" rx="9" fill="var(--glow, #c6f432)" />
      <path
        d="M16 6.5c-5.2 3.4-7.6 7.4-7.6 11.3 0 4.3 3.4 7.7 7.6 7.7s7.6-3.4 7.6-7.7c0-3.9-2.4-7.9-7.6-11.3Z"
        fill="none"
        stroke="#0a1204"
        strokeWidth="1.6"
      />
      <path d="M16 25.5V12.2m0 6.1 3.6-3.2M16 21.4l-3.4-2.9" stroke="#0a1204" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16" cy="12" r="1.6" fill="#0a1204" />
    </svg>
  );
}

export function Logo({ className, href = "/" }: { className?: string; href?: string }) {
  return (
    <Link href={href} className={cn("inline-flex items-center gap-2.5", className)} aria-label="FoodTrace home">
      <LogoMark />
      <span className="display text-[1.55rem] leading-none text-foreground">FoodTrace</span>
    </Link>
  );
}

import { AnimatedNumber } from "@/components/data/animated-number";
import { cn } from "@/lib/utils";

export function StatCard({
  label, value, hint, tone = "default",
}: { label: string; value: number; hint?: string; tone?: "default" | "warning" | "critical" }) {
  return (
    <div className="rounded-xl border border-border bg-card p-5 transition-shadow hover:shadow-[0_1px_0_rgba(24,61,50,0.04),0_8px_24px_-12px_rgba(24,61,50,0.18)]">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className={cn("mt-3 font-heading text-[2rem] leading-none tracking-tight tabular-nums",
        tone === "warning" && "text-warning-foreground", tone === "critical" && "text-critical")}>
        <AnimatedNumber value={value} />
      </p>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="rounded-xl border border-border bg-card p-5" aria-hidden="true">
      <div className="h-3 w-24 rounded bg-muted" />
      <div className="mt-4 h-8 w-20 rounded bg-muted" />
    </div>
  );
}

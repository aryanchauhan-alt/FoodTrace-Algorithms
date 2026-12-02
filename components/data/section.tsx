import { cn } from "@/lib/utils";

export function Section({
  title, description, actions, children, className, bodyClassName,
}: { title: string; description?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-border bg-card", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-[0.95rem] font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

export function KeyValues({ items, columns = 2 }: { items: { label: string; value: React.ReactNode }[]; columns?: 2 | 3 | 4 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4", columns === 2 && "sm:grid-cols-2", columns === 3 && "sm:grid-cols-3", columns === 4 && "sm:grid-cols-2 lg:grid-cols-4")}>
      {items.map((i) => (
        <div key={i.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{i.label}</dt>
          <dd className="mt-0.5 truncate text-sm">{i.value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SkeletonBlock({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-xl border border-border bg-card", className)} />;
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div aria-hidden="true" className="rounded-xl border border-border bg-card p-3">
      <div className="mb-3 h-9 w-64 rounded-lg bg-muted" />
      {Array.from({ length: rows }, (_, i) => <div key={i} className="mb-2 h-9 animate-pulse rounded bg-muted/60" />)}
    </div>
  );
}

export function MiniStat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: "warning" | "critical" | "good" }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn("mt-1 font-heading text-2xl tabular-nums", tone === "warning" && "text-warning-foreground dark:text-warning",
        tone === "critical" && "text-critical", tone === "good" && "text-success")}>{value}</p>
    </div>
  );
}

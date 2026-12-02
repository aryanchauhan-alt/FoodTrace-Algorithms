import { cn } from "@/lib/utils";
import { humanize } from "@/lib/format";

type Tone = "neutral" | "good" | "info" | "warning" | "critical" | "muted";

const TONE: Record<string, Tone> = {
  // generic
  active: "good", suspended: "critical", accepted: "good", released: "good", pass: "good", available: "good",
  completed: "good", delivered: "good", recovered: "good", organic: "good",
  pending: "info", planned: "info", in_progress: "info", in_transit: "info", investigating: "warning",
  quarantined: "critical", rejected: "critical", recalled: "critical", fail: "critical", critical: "critical",
  on_hold: "warning", hold: "warning", delayed: "warning", high: "warning", medium: "info", low: "muted",
  cancelled: "muted", expired: "critical", gap: "info", conventional: "muted",
};

const STYLES: Record<Tone, string> = {
  neutral: "bg-secondary text-secondary-foreground border-border",
  good: "bg-success/10 text-success border-success/25",
  info: "bg-info/8 text-info border-info/25",
  warning: "bg-warning/12 text-warning-foreground border-warning/35 dark:text-warning",
  critical: "bg-critical/10 text-critical border-critical/25",
  muted: "bg-muted text-muted-foreground border-border",
};

export function StatusBadge({ status, tone, className }: { status: string | null | undefined; tone?: Tone; className?: string }) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const t = tone ?? TONE[status] ?? "neutral";
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", STYLES[t], className)}>
      <span className="size-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {humanize(status)}
    </span>
  );
}

export function Code({ children }: { children: React.ReactNode }) {
  return <span className="font-mono text-[0.8rem] tracking-tight text-foreground">{children}</span>;
}

export function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-6">
      <div className="h-3 w-40 rounded bg-muted" />
      <div className="h-9 w-72 rounded bg-muted" />
      <div className="grid gap-3 sm:grid-cols-4">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-20 animate-pulse rounded-xl border border-border bg-card" />)}</div>
      <div className="h-80 animate-pulse rounded-xl border border-border bg-card" />
    </div>
  );
}

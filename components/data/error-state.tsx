import { TriangleAlert } from "lucide-react";

export function ErrorState({ title = "Couldn't load this data", detail }: { title?: string; detail?: string }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-destructive/25 bg-destructive/5 p-5 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
      <div>
        <p className="font-medium text-destructive">{title}</p>
        {detail && <p className="mt-1 text-muted-foreground">{detail}</p>}
      </div>
    </div>
  );
}

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function FormField({
  name,
  label,
  errors,
  hint,
  ...input
}: React.ComponentProps<"input"> & { name: string; label: string; errors?: string[]; hint?: React.ReactNode }) {
  const id = `f-${name}`;
  const describedBy = errors?.length ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="grid gap-1.5">
      <div className="flex items-baseline justify-between">
        <Label htmlFor={id}>{label}</Label>
        {hint && <span id={`${id}-hint`} className="text-xs text-muted-foreground">{hint}</span>}
      </div>
      <Input id={id} name={name} aria-invalid={errors?.length ? true : undefined} aria-describedby={describedBy}
             className="h-10 bg-card" {...input} />
      {errors?.length ? (
        <p id={`${id}-error`} className="text-xs text-destructive">{errors[0]}</p>
      ) : null}
    </div>
  );
}

export function FormMessage({ status, message }: { status: "idle" | "error" | "success"; message?: string }) {
  if (!message) return null;
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={
        status === "error"
          ? "rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm text-destructive"
          : "rounded-lg border border-success/25 bg-secondary px-3 py-2.5 text-sm text-secondary-foreground"
      }
    >
      {message}
    </p>
  );
}

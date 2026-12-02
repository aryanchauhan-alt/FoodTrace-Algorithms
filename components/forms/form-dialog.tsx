"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { AnimatePresence, motion } from "motion/react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { ActionResult } from "@/lib/action-result";
import { cn } from "@/lib/utils";

export type FieldSpec = {
  name: string;
  label: string;
  type?: "text" | "number" | "date" | "datetime-local" | "textarea" | "select" | "checkbox" | "email";
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  step?: string;
  min?: string | number;
  max?: string | number;
  full?: boolean;
  required?: boolean;
};

export const selectClass =
  "h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

/**
 * Generic create/edit dialog. Validates client-side with the same Zod schema the server action re-checks,
 * then calls the server action (which runs as the signed-in user, so RLS and DB constraints apply).
 */
export function FormDialog({
  trigger, title, description, schema, fields, defaultValues = {}, action, submitLabel = "Save",
  onDone, triggerVariant = "default", triggerSize = "default", children,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  schema: z.ZodType;
  fields: FieldSpec[];
  defaultValues?: Record<string, unknown>;
  action: (values: Record<string, unknown>) => Promise<ActionResult<unknown>>;
  submitLabel?: string;
  onDone?: (result: ActionResult<unknown>) => void;
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "destructive";
  triggerSize?: "default" | "sm" | "lg";
  children?: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const router = useRouter();
  const form = useForm<Record<string, unknown>>({ defaultValues });
  const { errors } = form.formState;

  const submit = form.handleSubmit((raw) => {
    setFormError(null);
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        form.setError(String(issue.path[0] ?? "root"), { message: issue.message });
      }
      return;
    }
    start(async () => {
      const result = await action(parsed.data as Record<string, unknown>);
      if (!result.ok) {
        if (result.fieldErrors) Object.entries(result.fieldErrors).forEach(([k, m]) => form.setError(k, { message: m }));
        setFormError(result.message);
        return;
      }
      toast.success(result.message);
      setOpen(false);
      form.reset(defaultValues);
      onDone?.(result);
      router.refresh();
    });
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setFormError(null); form.clearErrors(); } }}>
      <DialogTrigger render={<Button variant={triggerVariant} size={triggerSize} />}>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl font-normal">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          {children}
          <div className="grid gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const id = `fd-${f.name}`;
              const err = errors[f.name]?.message as string | undefined;
              const common = { id, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${id}-err` : f.hint ? `${id}-hint` : undefined };
              return (
                <div key={f.name} className={cn("grid gap-1.5", (f.full || f.type === "textarea") && "sm:col-span-2")}>
                  {f.type === "checkbox" ? (
                    <label htmlFor={id} className="flex items-center gap-2 text-sm">
                      <input type="checkbox" {...common} {...form.register(f.name)} className="size-4 accent-[var(--primary)]" />
                      {f.label}
                    </label>
                  ) : (
                    <Label htmlFor={id}>{f.label}{f.required && <span className="text-destructive"> *</span>}</Label>
                  )}
                  {f.type === "textarea" ? (
                    <Textarea {...common} placeholder={f.placeholder} rows={3} {...form.register(f.name)} />
                  ) : f.type === "select" ? (
                    <select {...common} className={selectClass} {...form.register(f.name)}>
                      <option value="">Select…</option>
                      {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === "checkbox" ? null : (
                    <Input {...common} type={f.type ?? "text"} step={f.step} min={f.min} max={f.max}
                           placeholder={f.placeholder} className="h-9" {...form.register(f.name)} />
                  )}
                  {err ? <p id={`${id}-err`} className="text-xs text-destructive">{err}</p>
                       : f.hint ? <p id={`${id}-hint`} className="text-xs text-muted-foreground">{f.hint}</p> : null}
                </div>
              );
            })}
          </div>
          <AnimatePresence>
            {formError && (
              <motion.p role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                        className="rounded-lg border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                {formError}
              </motion.p>
            )}
          </AnimatePresence>
          <DialogFooter>
            <Button type="submit" disabled={pending}>
              {pending && <Loader2 className="animate-spin" aria-hidden="true" />}{submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

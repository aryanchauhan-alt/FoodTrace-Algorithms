"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/action-result";

/** Confirmation dialog for irreversible or significant actions (delete, dispatch, release…). */
export function ConfirmAction({
  trigger, title, description, confirmLabel, action, variant = "default", triggerVariant = "outline",
  triggerSize = "default", redirectTo,
}: {
  trigger: React.ReactNode; title: string; description: React.ReactNode; confirmLabel: string;
  action: () => Promise<ActionResult<unknown>>; variant?: "default" | "destructive";
  triggerVariant?: "default" | "outline" | "secondary" | "ghost" | "destructive"; triggerSize?: "default" | "sm";
  redirectTo?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = () =>
    start(async () => {
      const r = await action();
      if (!r.ok) { toast.error(r.message); return; }
      toast.success(r.message);
      setOpen(false);
      if (redirectTo) router.push(redirectTo); else router.refresh();
    });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={triggerVariant} size={triggerSize} />}>{trigger}</DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-xl font-normal">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant={variant} onClick={run} disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />}{confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

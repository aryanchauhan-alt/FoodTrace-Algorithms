"use client";

import { useActionState, useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormField } from "@/features/auth/form-field";
import { updateProfile, type ProfileState } from "@/features/settings/actions";

export function ProfileForm({ fullName }: { fullName: string }) {
  const [state, action, pending] = useActionState(updateProfile, { status: "idle" } as ProfileState);
  useEffect(() => {
    if (state.status === "success") toast.success(state.message);
    if (state.status === "error") toast.error(state.message);
  }, [state]);
  return (
    <form action={action} className="grid max-w-md gap-4">
      <FormField name="fullName" label="Display name" defaultValue={fullName} required
                 errors={state.status === "error" && state.message ? [state.message] : undefined} />
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save changes"}</Button></div>
    </form>
  );
}

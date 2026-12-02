"use client";

import Link from "next/link";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Reveal } from "@/components/motion/reveal";
import {
  requestPasswordReset,
  signIn,
  signUp,
  updatePassword,
  type FormState,
} from "@/features/auth/actions";
import { FormField, FormMessage } from "@/features/auth/form-field";
import { SubmitButton } from "@/features/auth/submit-button";

const idle: FormState = { status: "idle" };

const LINK_ERRORS: Record<string, string> = {
  "link-expired": "That link is invalid or has expired. Request a new one.",
};

export function LoginForm() {
  const params = useSearchParams();
  const [state, action, pending] = useActionState(signIn, idle);
  const linkError = LINK_ERRORS[params.get("error") ?? ""];
  return (
    <Reveal>
      <form action={action} className="grid gap-4" noValidate>
        <input type="hidden" name="next" value={params.get("next") ?? "/app"} />
        <FormMessage status="error" message={state.status === "error" ? state.message : linkError} />
        <FormField name="email" label="Email" type="email" autoComplete="email" required
                   defaultValue={state.values?.email} errors={state.fieldErrors?.email} />
        <FormField name="password" label="Password" type="password" autoComplete="current-password" required
                   errors={state.fieldErrors?.password}
                   hint={<Link href="/forgot-password" className="underline-offset-4 hover:text-foreground hover:underline">Forgot password?</Link>} />
        <SubmitButton pending={pending}>Sign in</SubmitButton>
      </form>
    </Reveal>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(signUp, idle);
  if (state.status === "success") return <FormMessage status="success" message={state.message} />;
  return (
    <Reveal>
      <form action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField name="fullName" label="Full name" autoComplete="name" required defaultValue={state.values?.fullName}
                   errors={state.fieldErrors?.fullName} />
        <FormField name="email" label="Work email" type="email" autoComplete="email" required defaultValue={state.values?.email}
                   errors={state.fieldErrors?.email} />
        <FormField name="password" label="Password" type="password" autoComplete="new-password" required
                   errors={state.fieldErrors?.password} hint="8+ characters, letters and numbers" />
        <SubmitButton pending={pending}>Create account</SubmitButton>
        <p className="text-xs leading-relaxed text-muted-foreground">
          New accounts start with read-only retailer access. A FoodTrace administrator assigns your organisation
          and role.
        </p>
      </form>
    </Reveal>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, idle);
  if (state.status === "success") return <FormMessage status="success" message={state.message} />;
  return (
    <Reveal>
      <form action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField name="email" label="Email" type="email" autoComplete="email" required defaultValue={state.values?.email}
                   errors={state.fieldErrors?.email} />
        <SubmitButton pending={pending}>Send reset link</SubmitButton>
      </form>
    </Reveal>
  );
}

export function ResetPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, idle);
  return (
    <Reveal>
      <form action={action} className="grid gap-4" noValidate>
        <FormMessage status={state.status} message={state.message} />
        <FormField name="password" label="New password" type="password" autoComplete="new-password" required
                   errors={state.fieldErrors?.password} hint="8+ characters, letters and numbers" />
        <FormField name="confirm" label="Confirm password" type="password" autoComplete="new-password" required
                   errors={state.fieldErrors?.confirm} />
        <SubmitButton pending={pending}>Update password</SubmitButton>
      </form>
    </Reveal>
  );
}

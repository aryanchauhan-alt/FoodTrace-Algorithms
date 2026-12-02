"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/env";
import {
  newPasswordSchema,
  resetRequestSchema,
  safeNext,
  signInSchema,
  signUpSchema,
} from "@/lib/validation/auth";

export type FormState = {
  status: "idle" | "error" | "success";
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  /** Non-secret values echoed back so React's post-action form reset keeps what the user typed. */
  values?: { email?: string; fullName?: string };
};

const fieldErrors = (e: { issues: { path: PropertyKey[]; message: string }[] }) => {
  const out: Record<string, string[]> = {};
  for (const issue of e.issues) {
    const k = String(issue.path[0] ?? "form");
    (out[k] ??= []).push(issue.message);
  }
  return out;
};

export async function signIn(_: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? "") };
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      status: "error",
      values,
      message:
        error.code === "email_not_confirmed"
          ? "Please confirm your email address first — check your inbox."
          : "Incorrect email or password.",
    };
  }
  redirect(safeNext(formData.get("next")));
}

export async function signUp(_: FormState, formData: FormData): Promise<FormState> {
  const values = { email: String(formData.get("email") ?? ""), fullName: String(formData.get("fullName") ?? "") };
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error), values };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl()}/auth/callback?next=/app`,
    },
  });
  if (error) {
    return {
      status: "error",
      values,
      message: error.code === "user_already_exists" ? "An account with this email already exists." : error.message,
    };
  }
  if (!data.session) {
    return {
      status: "success",
      message: "Account created. Check your inbox and confirm your email to sign in.",
    };
  }
  redirect("/app");
}

export async function requestPasswordReset(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = resetRequestSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrors(parsed.error), values: { email: String(formData.get("email") ?? "") } };
  }

  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${siteUrl()}/auth/callback?next=/reset-password`,
  });
  // Same response whether or not the account exists (no account enumeration).
  return {
    status: "success",
    message: "If an account exists for that address, a reset link is on its way.",
  };
}

export async function updatePassword(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) {
    return { status: "error", message: "Your reset link has expired. Request a new one." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return {
      status: "error",
      message:
        error.code === "same_password" ? "Choose a password different from your current one." : error.message,
    };
  }
  redirect("/app?notice=password-updated");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

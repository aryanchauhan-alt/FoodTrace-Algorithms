import type { Metadata } from "next";
import { AuthHeading } from "@/features/auth/auth-heading";
import { ResetPasswordForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <AuthHeading title="Choose a new password" subtitle="You followed a secure reset link. Set your new password below." />
      <ResetPasswordForm />
    </>
  );
}

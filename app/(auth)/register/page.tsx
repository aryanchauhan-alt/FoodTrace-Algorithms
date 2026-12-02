import type { Metadata } from "next";
import Link from "next/link";
import { AuthHeading } from "@/features/auth/auth-heading";
import { RegisterForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage() {
  return (
    <>
      <AuthHeading title="Create your account" subtitle="Join your organisation's traceability workspace." />
      <RegisterForm />
      <p className="mt-8 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline-offset-4 hover:underline">Sign in</Link>
      </p>
    </>
  );
}

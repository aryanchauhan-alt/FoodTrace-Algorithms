import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthHeading, FormSkeleton } from "@/features/auth/auth-heading";
import { LoginForm } from "@/features/auth/forms";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <>
      <AuthHeading title="Welcome back" subtitle="Sign in to the FoodTrace command centre." />
      <Suspense fallback={<FormSkeleton />}>
        <LoginForm />
      </Suspense>
      <p className="mt-8 text-sm text-muted-foreground">
        New to FoodTrace?{" "}
        <Link href="/register" className="font-medium text-primary underline-offset-4 hover:underline">Create an account</Link>
      </p>
    </>
  );
}

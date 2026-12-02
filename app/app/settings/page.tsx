import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { AccountPanel } from "@/features/settings/account-panel";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" description="Your profile and access level." crumbs={[{ label: "Settings" }]} />
      <Suspense fallback={<div className="h-64 rounded-xl border border-border bg-card" aria-hidden="true" />}>
        <AccountPanel />
      </Suspense>
    </>
  );
}

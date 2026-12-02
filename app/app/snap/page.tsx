import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { SnapRecall } from "@/features/snap/snap-recall";
import { aiConfigured } from "@/lib/ai/gemini";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Snap-to-Recall" };

async function Body() {
  const user = await requireUser();
  return <SnapRecall aiReady={aiConfigured()} inspector={user.fullName}
                     canRecord={user.role === "super_admin" || user.role === "quality_inspector"} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Snap-to-Recall" crumbs={[{ label: "Recalls", href: "/app/recalls" }, { label: "Snap-to-Recall" }]}
                  description="Photograph a lab report. AI vision reads the lot and the result, the database traces every shop it reached, and a recall notice is drafted in English and Hindi." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl border border-border bg-card" />}><Body /></Suspense>
    </>
  );
}

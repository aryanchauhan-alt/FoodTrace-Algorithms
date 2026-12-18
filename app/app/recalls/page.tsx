import type { Metadata } from "next";
import { Suspense } from "react";
import { Biohazard } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { TableSkeleton } from "@/components/data/section";
import { RecallsTable } from "@/features/recall/recalls-table";
import { ButtonLink } from "@/components/ui/button-link";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Recalls" };

async function Rows() {
  const sb = await createClient();
  const { data } = await sb.from("v_recall_summary").select("*").order("opened_at", { ascending: false });
  return <RecallsTable rows={data ?? []} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Recalls" crumbs={[{ label: "Recalls" }]} description="Food-safety investigations and recalls, with status, severity and date filtering."
                  actions={<ButtonLink href="/app/recalls/simulate" className="bg-critical text-white hover:bg-critical/90"><Biohazard data-icon="inline-start" />Impact simulator</ButtonLink>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { Biohazard } from "lucide-react";
import { PageHeader } from "@/components/app-shell/page-header";
import { Section, TableSkeleton } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { ButtonLink } from "@/components/ui/button-link";
import { fmtDate, fmtInt, humanize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Recalls" };

async function Rows() {
  const sb = await createClient();
  const { data } = await sb.from("v_recall_summary").select("*").order("opened_at", { ascending: false });
  return (
    <Section title="Recall register" description="Investigations and recalls with recovery progress" bodyClassName="p-0">
      <SimpleTable caption="Recalls" rows={data ?? []} rowKey={(r) => r.id!} empty="No recalls on record"
        columns={[
          { header: "Recall", cell: (r) => <Code>{r.recall_code}</Code> },
          { header: "Title", cell: (r) => r.title, className: "px-4 py-2.5" },
          { header: "Hazard", cell: (r) => humanize(r.hazard_type) },
          { header: "Severity", cell: (r) => <StatusBadge status={r.severity} /> },
          { header: "Opened", cell: (r) => fmtDate(r.opened_at) },
          { header: "Recovered", cell: (r) => r.units_affected ? `${fmtInt(r.units_recovered)} / ${fmtInt(r.units_affected)}` : "—" },
          { header: "Status", cell: (r) => <StatusBadge status={r.status} /> },
        ]} />
    </Section>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Recalls" crumbs={[{ label: "Recalls" }]} description="Food-safety investigations and recalls."
                  actions={<ButtonLink href="/app/recalls/simulate" className="bg-critical text-white hover:bg-critical/90"><Biohazard data-icon="inline-start" />Impact simulator</ButtonLink>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

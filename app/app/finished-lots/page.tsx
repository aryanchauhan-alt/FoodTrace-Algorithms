import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { TableSkeleton } from "@/components/data/section";
import { FinishedLotsTable } from "@/features/operations/tables";
import { listFinishedLots } from "@/services/operations";

export const metadata: Metadata = { title: "Finished lots" };

async function Rows() {
  return <FinishedLotsTable rows={await listFinishedLots()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Finished lots" description="Packed, labelled lots — the unit of distribution, verification and recall."
                  crumbs={[{ label: "Finished lots" }]} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { RetailersTable } from "@/features/master/tables";
import { listRetailers } from "@/services/master";

export const metadata: Metadata = { title: "Retailers" };

async function Rows() {
  return <RetailersTable rows={await listRetailers()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Retailers" description="Downstream customers that receive shipments." crumbs={[{ label: "Retailers" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="retailer" /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

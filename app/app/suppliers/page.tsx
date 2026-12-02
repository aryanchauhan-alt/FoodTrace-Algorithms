import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { SuppliersTable } from "@/features/master/tables";
import { listSuppliers } from "@/services/master";

export const metadata: Metadata = { title: "Suppliers" };

async function Rows() {
  return <SuppliersTable rows={await listSuppliers()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Suppliers" description="Companies that deliver ingredient lots, with reliability scores computed from their history." crumbs={[{ label: "Suppliers" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="supplier" defaults={{ status: "active" }} todayFields={["onboarded_on"]} /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

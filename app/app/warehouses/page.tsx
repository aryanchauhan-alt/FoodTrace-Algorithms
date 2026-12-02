import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { WarehousesTable } from "@/features/master/tables";
import { listWarehouses } from "@/services/master";

export const metadata: Metadata = { title: "Warehouses" };

async function Rows() {
  return <WarehousesTable rows={await listWarehouses()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Warehouses" description="Storage locations with stock status and utilisation." crumbs={[{ label: "Warehouses" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="warehouse" defaults={{ is_active: true }} /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

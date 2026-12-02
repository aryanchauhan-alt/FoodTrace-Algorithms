import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { FarmsTable } from "@/features/master/tables";
import { listFarms } from "@/services/master";

export const metadata: Metadata = { title: "Farms" };

async function Rows() {
  return <FarmsTable rows={await listFarms()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Farms" description="Origins of every raw ingredient, with location and certification." crumbs={[{ label: "Farms" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="farm" defaults={{ state: "Vardhan Pradesh", certification: "conventional" }} /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

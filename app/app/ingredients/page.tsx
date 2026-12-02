import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { IngredientsTable } from "@/features/master/tables";
import { listIngredients } from "@/services/master";

export const metadata: Metadata = { title: "Ingredients" };

async function Rows() {
  return <IngredientsTable rows={await listIngredients()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Ingredients" description="The raw-material catalogue, including declared allergens." crumbs={[{ label: "Ingredients" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="ingredient" /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

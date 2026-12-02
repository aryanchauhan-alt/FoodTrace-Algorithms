import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { IfRole } from "@/components/app-shell/if-role";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { ProductsTable } from "@/features/master/tables";
import { listProducts } from "@/services/master";

export const metadata: Metadata = { title: "Products" };

async function Rows() {
  return <ProductsTable rows={await listProducts()} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Products" description="Finished-goods catalogue with live saleable stock." crumbs={[{ label: "Products" }]}
                  actions={<Suspense fallback={null}><IfRole roles={["super_admin"]}><CreateMasterButton entity="product" defaults={{ is_active: true, min_stock_units: 0 }} /></IfRole></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { TableSkeleton } from "@/components/data/section";
import { OrderLotButton } from "@/features/ingredient-lots/lot-forms";
import { IngredientLotsTable } from "@/features/operations/tables";
import { getCurrentUser } from "@/lib/auth";
import { listIngredientLots, listOptions } from "@/services/operations";

export const metadata: Metadata = { title: "Ingredient lots" };

async function Rows() {
  return <IngredientLotsTable rows={await listIngredientLots()} />;
}

async function OrderAction() {
  const user = await getCurrentUser();
  if (!user || !["super_admin", "supplier"].includes(user.role)) return null;
  const o = await listOptions();
  const supplierId = user.role === "supplier" ? o.suppliers.find((s) => s.supplier_code === user.organisation?.code)?.id : undefined;
  if (user.role === "supplier" && !supplierId) return null;
  return <OrderLotButton ingredients={o.ingredients} suppliers={o.suppliers} farms={o.farms} factories={o.factories} lockedSupplierId={supplierId} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Ingredient lots" description="Every physical delivery of raw material — the starting point of forward traceability."
                  crumbs={[{ label: "Ingredient lots" }]} actions={<Suspense fallback={null}><OrderAction /></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Rows /></Suspense>
    </>
  );
}

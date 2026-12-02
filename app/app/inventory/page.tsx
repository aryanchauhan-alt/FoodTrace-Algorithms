import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { MiniStat, TableSkeleton } from "@/components/data/section";
import { InventoryTabs } from "@/features/inventory/inventory-tabs";
import { InventoryTable, MovementsTable } from "@/features/operations/tables";
import { daysUntil, fmtInt } from "@/lib/format";
import { listInventory, listMovements } from "@/services/operations";

export const metadata: Metadata = { title: "Inventory" };

async function Body() {
  const [stock, ledger] = await Promise.all([listInventory(), listMovements()]);
  const sum = (f: (r: (typeof stock)[number]) => boolean) => stock.filter(f).reduce((a, r) => a + r.quantity_on_hand, 0);
  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Units on hand" value={fmtInt(sum(() => true))} />
        <MiniStat label="Saleable" value={fmtInt(sum((r) => r.status === "available" && r.lot?.status === "released" && daysUntil(r.lot.expiry_date) >= 0))} tone="good" />
        <MiniStat label="On hold" value={fmtInt(sum((r) => r.status === "hold"))} tone="warning" />
        <MiniStat label="Quarantined" value={fmtInt(sum((r) => r.status === "quarantined"))} tone="critical" />
        <MiniStat label="Expiring ≤ 7 days" value={fmtInt(sum((r) => !!r.lot && daysUntil(r.lot.expiry_date) >= 0 && daysUntil(r.lot.expiry_date) <= 7))} tone="warning" />
      </div>
      <InventoryTabs stock={<InventoryTable rows={stock} />} ledger={<MovementsTable rows={ledger} />} />
    </>
  );
}

export default function Page() {
  return (
    <>
      <PageHeader title="Inventory" description="Stock by lot and warehouse, earliest expiry first. Balances change only through the append-only movement ledger."
                  crumbs={[{ label: "Inventory" }]} />
      <Suspense fallback={<TableSkeleton rows={12} />}><Body /></Suspense>
      <p className="mt-4 text-xs text-muted-foreground">To adjust, write off, transfer or quarantine stock, open the warehouse that holds it.</p>
    </>
  );
}

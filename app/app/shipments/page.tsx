import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { MiniStat, TableSkeleton } from "@/components/data/section";
import { ShipmentsTable } from "@/features/operations/tables";
import { CreateShipmentButton } from "@/features/shipments/shipment-forms";
import { getCurrentUser } from "@/lib/auth";
import { fmtInt, fmtPct } from "@/lib/format";
import { listOptions, listSaleableByWarehouse, listShipments } from "@/services/operations";

export const metadata: Metadata = { title: "Shipments" };

async function Body() {
  const rows = await listShipments();
  const delivered = rows.filter((r) => r.status === "delivered");
  return (
    <>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <MiniStat label="Planned" value={fmtInt(rows.filter((r) => r.status === "planned").length)} />
        <MiniStat label="On the road" value={fmtInt(rows.filter((r) => r.status === "in_transit").length)} />
        <MiniStat label="Delayed" value={fmtInt(rows.filter((r) => r.status === "delayed").length)} tone="warning" />
        <MiniStat label="On-time delivery" value={delivered.length ? fmtPct((100 * delivered.filter((r) => !r.is_late).length) / delivered.length) : "—"} />
        <MiniStat label="Cold-chain excursions" value={fmtInt(rows.filter((r) => r.has_temperature_excursion).length)} tone="critical" />
      </div>
      <ShipmentsTable rows={rows} />
    </>
  );
}

async function Action() {
  const user = await getCurrentUser();
  if (!user || !["super_admin", "warehouse_manager"].includes(user.role)) return null;
  const [o, stock] = await Promise.all([listOptions(), listSaleableByWarehouse()]);
  const warehouses = user.role === "warehouse_manager" ? o.warehouses.filter((w) => w.warehouse_code === user.organisation?.code) : o.warehouses;
  return warehouses.length ? <CreateShipmentButton warehouses={warehouses} retailers={o.retailers} stock={stock} /> : null;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Shipments" description="Outbound distribution to retailers, with FEFO allocation, cold-chain telemetry and delivery tracking."
                  crumbs={[{ label: "Shipments" }]} actions={<Suspense fallback={null}><Action /></Suspense>} />
      <Suspense fallback={<TableSkeleton rows={12} />}><Body /></Suspense>
    </>
  );
}

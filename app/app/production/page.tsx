import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { TableSkeleton } from "@/components/data/section";
import { CreateMasterButton } from "@/features/master/master-form";
import { FactoriesTable } from "@/features/master/tables";
import { BatchesTable } from "@/features/operations/tables";
import { CreateBatchButton } from "@/features/production/batch-form";
import { ProductionTabs } from "@/features/production/production-tabs";
import { getCurrentUser } from "@/lib/auth";
import { fmtInt } from "@/lib/format";
import { cn } from "@/lib/utils";
import { listFactories } from "@/services/master";
import { listBatches, listConsumableLots, listOptions } from "@/services/operations";

export const metadata: Metadata = { title: "Production" };

async function Body({ searchParams }: { searchParams: PageProps<"/app/production">["searchParams"] }) {
  const { factory } = await searchParams;
  const factoryId = typeof factory === "string" ? factory : undefined;
  const [factories, rows] = await Promise.all([listFactories(), listBatches(factoryId)]);
  return (
    <ProductionTabs
      batchCount={rows.length}
      factoryCount={factories.length}
      batches={
        <>
          <nav aria-label="Factories" className="mb-4 flex flex-wrap gap-2">
            <Link href="/app/production" className={cn("rounded-full border px-3 py-1 text-xs", !factoryId ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary")}>All factories</Link>
            {factories.map((f) => (
              <Link key={f.id} href={`/app/production?factory=${f.id}`}
                    className={cn("rounded-full border px-3 py-1 text-xs", factoryId === f.id ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary")}>
                {f.name} <span className="opacity-70">· {fmtInt(f.daily_capacity_units)}/day</span>
              </Link>
            ))}
          </nav>
          <BatchesTable rows={rows} />
        </>
      }
      factories={<FactoriesTable rows={factories} />}
    />
  );
}

async function Actions() {
  const user = await getCurrentUser();
  if (!user || !["super_admin", "manufacturer"].includes(user.role)) return null;
  const [o, lots] = await Promise.all([listOptions(), listConsumableLots()]);
  const factories = user.role === "manufacturer" ? o.factories.filter((f) => f.factory_code === user.organisation?.code) : o.factories;
  return (
    <>
      {user.role === "super_admin" && <CreateMasterButton entity="factory" defaults={{ is_active: true }} />}
      {factories.length > 0 && <CreateBatchButton factories={factories} products={o.products} lots={lots} />}
    </>
  );
}

export default function Page({ searchParams }: PageProps<"/app/production">) {
  return (
    <>
      <PageHeader title="Production" description="Batches, their ingredient inputs and output — each created in one transaction."
                  crumbs={[{ label: "Production" }]} actions={<Suspense fallback={null}><Actions /></Suspense>} />
      <Suspense fallback={<TableSkeleton />}><Body searchParams={searchParams} /></Suspense>
    </>
  );
}

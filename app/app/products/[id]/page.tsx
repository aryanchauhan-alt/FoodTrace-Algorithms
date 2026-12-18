import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { DateSimpleTable } from "@/components/data/date-simple-table";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { daysUntil, fmtDate, fmtInt, fmtNum, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getProduct } from "@/services/master";

export const metadata: Metadata = { title: "Product" };

async function Detail({ params }: { params: PageProps<"/app/products/[id]">["params"] }) {
  const { id } = await params;
  const { product, batches, stock } = await getProduct(id);
  const saleable = stock.filter((s) => s.status === "available" && s.lot?.status === "released" && daysUntil(s.lot.expiry_date) >= 0)
                        .reduce((a, s) => a + s.quantity_on_hand, 0);
  return (
    <>
      <PageHeader title={product.name} description={product.description}
                  crumbs={[{ label: "Products", href: "/app/products" }, { label: product.sku }]}
                  actions={<MasterActions entity="product" record={product} name={product.name} />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Batches produced" value={fmtInt(batches.length)} />
        <MiniStat label="Units produced" value={fmtInt(batches.reduce((a, b) => a + (b.produced_units ?? 0), 0))} />
        <MiniStat label="Saleable stock" value={fmtInt(saleable)} tone={saleable < product.min_stock_units ? "warning" : undefined} />
        <MiniStat label="Average yield" value={`${fmtNum(batches.filter((b) => b.produced_units).reduce((a, b) => a + Number(b.yield_pct), 0) / Math.max(1, batches.filter((b) => b.produced_units).length))}%`} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Specification">
          <KeyValues items={[
            { label: "SKU", value: <Code>{product.sku}</Code> }, { label: "Category", value: humanize(product.category) },
            { label: "Pack", value: `${fmtNum(product.net_quantity)} ${product.net_unit}` }, { label: "Shelf life", value: `${product.shelf_life_days} days` },
            { label: "Storage", value: humanize(product.storage_condition) }, { label: "Minimum stock", value: fmtInt(product.min_stock_units) },
          ]} />
        </Section>
        <Section title="Stock by lot" description="Lots currently held in warehouses (FEFO order)" className="lg:col-span-2" bodyClassName="p-0">
          <SimpleTable caption="Stock" empty="No stock on hand" rowKey={(s) => s.id}
            rows={[...stock].sort((a, b) => (a.lot?.expiry_date ?? "").localeCompare(b.lot?.expiry_date ?? ""))}
            columns={[
              { header: "Lot", cell: (s) => <TL href={s.lot ? href.finishedLot(s.lot.id) : null}><Code>{s.lot?.lot_code}</Code></TL> },
              { header: "Warehouse", cell: (s) => <TL href={s.warehouse ? href.warehouse(s.warehouse.id) : null}>{s.warehouse?.name}</TL> },
              { header: "On hand", cell: (s) => fmtInt(s.quantity_on_hand) },
              { header: "Expiry", cell: (s) => s.lot ? `${fmtDate(s.lot.expiry_date)} (${daysUntil(s.lot.expiry_date)} d)` : "—" },
              { header: "Stock", cell: (s) => <StatusBadge status={s.status} /> },
              { header: "Lot status", cell: (s) => <StatusBadge status={s.lot?.status} /> },
            ]} />
        </Section>
      </div>
      <Section title="Production history" className="mt-6" bodyClassName="p-0">
        <DateSimpleTable
          caption="Batches"
          empty="No batches visible"
          dateFields={[
            { key: "primary", label: "Started" },
            { key: "secondary", label: "Completed" },
          ]}
          headers={[
            { label: "Batch" },
            { label: "Factory" },
            { label: "Started" },
            { label: "Planned" },
            { label: "Produced" },
            { label: "Yield" },
            { label: "Status" },
          ]}
          rows={batches.map((b) => ({
            id: b.id!,
            date: b.started_at,
            secondaryDate: b.completed_at,
            tr: (
              <tr key={b.id!} className="border-b border-border/70 last:border-0">
                <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.batch(b.id!)}><Code>{b.batch_code}</Code></TL></td>
                <td className="px-4 py-2.5 whitespace-nowrap">{b.factory_name}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(b.started_at)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtInt(b.planned_units)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtInt(b.produced_units)}</td>
                <td className="px-4 py-2.5 whitespace-nowrap">{fmtNum(b.yield_pct)}%</td>
                <td className="px-4 py-2.5 whitespace-nowrap"><StatusBadge status={b.status} /></td>
              </tr>
            ),
          }))}
        />
      </Section>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/products/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { DateSimpleTable } from "@/components/data/date-simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { fmtDate, fmtInt, fmtQty, humanize } from "@/lib/format";
import { href } from "@/lib/links";
import { getIngredient } from "@/services/master";

export const metadata: Metadata = { title: "Ingredient" };

async function Detail({ params }: { params: PageProps<"/app/ingredients/[id]">["params"] }) {
  const { id } = await params;
  const { ingredient, lots, products } = await getIngredient(id);
  const received = lots.reduce((a, l) => a + Number(l.quantity_received), 0);
  const consumed = lots.reduce((a, l) => a + l.consumed, 0);
  return (
    <>
      <PageHeader title={ingredient.name} description={`${humanize(ingredient.category)} · stored ${ingredient.storage_condition}`}
                  crumbs={[{ label: "Ingredients", href: "/app/ingredients" }, { label: ingredient.ingredient_code }]}
                  actions={<MasterActions entity="ingredient" record={ingredient} name={ingredient.name} />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Lots" value={fmtInt(lots.length)} />
        <MiniStat label={`Received (${ingredient.unit})`} value={fmtInt(received)} />
        <MiniStat label={`Consumed (${ingredient.unit})`} value={fmtInt(consumed)} />
        <MiniStat label="Quarantined lots" value={fmtInt(lots.filter((l) => l.status === "quarantined").length)}
                  tone={lots.some((l) => l.status === "quarantined") ? "critical" : undefined} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Specification">
          <KeyValues items={[
            { label: "Code", value: <Code>{ingredient.ingredient_code}</Code> }, { label: "Unit", value: ingredient.unit },
            { label: "Allergen", value: ingredient.is_allergen ? <StatusBadge status={ingredient.allergen_note} tone="warning" /> : "None" },
            { label: "Storage", value: humanize(ingredient.storage_condition) },
          ]} />
          <h3 className="mt-6 mb-2 text-xs font-medium text-muted-foreground">Used in products</h3>
          <ul className="flex flex-wrap gap-2">
            {products.length ? products.map((p) => (
              <li key={p.id}><Link href={href.product(p.id)} className="rounded-full border border-border px-2.5 py-1 text-xs hover:border-primary hover:text-primary">{p.name}</Link></li>
            )) : <li className="text-sm text-muted-foreground">Not yet consumed</li>}
          </ul>
        </Section>
        <Section title="Lots" className="lg:col-span-2" bodyClassName="p-0">
          <DateSimpleTable
            caption="Ingredient lots"
            dateFields={[
              { key: "primary", label: "Received" },
              { key: "secondary", label: "Expiry" },
            ]}
            headers={[
              { label: "Lot" },
              { label: "Supplier" },
              { label: "Farm" },
              { label: "Factory" },
              { label: "Received" },
              { label: "Remaining" },
              { label: "Status" },
            ]}
            rows={lots.map((l) => ({
              id: l.id,
              date: l.received_date,
              secondaryDate: l.expiry_date,
              tr: (
                <tr key={l.id} className="border-b border-border/70 last:border-0">
                  <td className="px-4 py-2.5 whitespace-nowrap"><TL href={href.ingredientLot(l.id)}><Code>{l.lot_code}</Code></TL></td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{l.supplier ? <TL href={href.supplier(l.supplier.id)}>{l.supplier.name}</TL> : "—"}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{l.farm ? <TL href={href.farm(l.farm.id)}>{l.farm.name}</TL> : "—"}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{l.factory?.name}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmtDate(l.received_date)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{fmtQty(Number(l.quantity_received) - l.consumed, ingredient.unit)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><StatusBadge status={l.status} /></td>
                </tr>
              ),
            }))}
          />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/ingredients/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

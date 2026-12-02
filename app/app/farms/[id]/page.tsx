import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { DetailSkeleton } from "@/components/data/detail-skeleton";
import { KeyValues, MiniStat, Section } from "@/components/data/section";
import { SimpleTable } from "@/components/data/simple-table";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { TL } from "@/components/data/tl";
import { MasterActions } from "@/features/master/detail-actions";
import { fmtDate, fmtInt, fmtNum, fmtQty } from "@/lib/format";
import { href } from "@/lib/links";
import { getFarm } from "@/services/master";

export const metadata: Metadata = { title: "Farm" };

async function Detail({ params }: { params: PageProps<"/app/farms/[id]">["params"] }) {
  const { id } = await params;
  const { farm, lots } = await getFarm(id);
  const suppliers = new Map(lots.filter((l) => l.supplier).map((l) => [l.supplier!.id, l.supplier!.name]));
  const ingredients = new Set(lots.map((l) => l.ingredient?.name));
  return (
    <>
      <PageHeader title={farm.name} description={`${farm.village}, ${farm.district} · ${farm.state}`}
                  crumbs={[{ label: "Farms", href: "/app/farms" }, { label: farm.farm_code }]}
                  actions={<MasterActions entity="farm" record={farm} name={farm.name} />} />
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MiniStat label="Ingredient lots" value={fmtInt(lots.length)} />
        <MiniStat label="Ingredients grown" value={fmtInt(ingredients.size)} />
        <MiniStat label="Suppliers buying" value={fmtInt(suppliers.size)} />
        <MiniStat label="Rejected / quarantined" value={fmtInt(lots.filter((l) => l.status === "rejected" || l.status === "quarantined").length)}
                  tone={lots.some((l) => l.status === "quarantined") ? "critical" : undefined} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Section title="Farm profile">
          <KeyValues items={[
            { label: "Code", value: <Code>{farm.farm_code}</Code> },
            { label: "Owner", value: farm.owner_name },
            { label: "Certification", value: <StatusBadge status={farm.certification} /> },
            { label: "Area", value: `${fmtNum(farm.area_hectares)} ha` },
            { label: "Coordinates", value: `${fmtNum(farm.latitude)}, ${fmtNum(farm.longitude)}` },
            { label: "Suppliers", value: [...suppliers].map(([sid, n], i) => <span key={sid}>{i > 0 && ", "}<TL href={href.supplier(sid)}>{n}</TL></span>) },
          ]} />
        </Section>
        <Section title="Ingredient lots from this farm" description="Every lot is traceable downstream to production" className="lg:col-span-2" bodyClassName="p-0">
          <SimpleTable caption="Ingredient lots" rows={lots} rowKey={(l) => l.id} empty="No lots from this farm are visible to you"
            columns={[
              { header: "Lot", cell: (l) => <TL href={href.ingredientLot(l.id)}><Code>{l.lot_code}</Code></TL> },
              { header: "Ingredient", cell: (l) => l.ingredient?.name },
              { header: "Supplier", cell: (l) => l.supplier ? <TL href={href.supplier(l.supplier.id)}>{l.supplier.name}</TL> : "—" },
              { header: "Harvested", cell: (l) => fmtDate(l.harvest_date) },
              { header: "Received", cell: (l) => fmtQty(l.quantity_received, l.ingredient?.unit) },
              { header: "Status", cell: (l) => <StatusBadge status={l.status} /> },
            ]} />
        </Section>
      </div>
    </>
  );
}

export default function Page({ params }: PageProps<"/app/farms/[id]">) {
  return <Suspense fallback={<DetailSkeleton />}><Detail params={params} /></Suspense>;
}

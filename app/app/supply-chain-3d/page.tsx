import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { WorldExperience } from "@/features/world/world-experience";
import { getJourney, getNetwork, listContaminationCandidates } from "@/services/world";

export const metadata: Metadata = { title: "3D supply chain" };

async function World() {
  const [network, journey, candidates] = await Promise.all([getNetwork(), getJourney(), listContaminationCandidates()]);
  return <WorldExperience network={network} journey={journey} candidates={candidates} />;
}

export default function Page() {
  return (
    <>
      <PageHeader title="Farm-to-fork world" crumbs={[{ label: "3D supply chain" }]}
                  description="Every building is a live database record and every road a real flow of goods. Explore it, follow a product, or simulate a contamination." />
      <Suspense fallback={<div className="h-[calc(100svh-9.5rem)] min-h-[560px] animate-pulse rounded-2xl border border-border bg-[#eef1e6]" />}>
        <World />
      </Suspense>
    </>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app-shell/page-header";
import { AlgorithmsWorkbench } from "@/features/algorithms/algorithms-workbench";
import { getAlgorithmWorkbenchData } from "@/services/algorithms";

export const metadata: Metadata = { title: "Algorithms Lab" };

async function Body() {
  const data = await getAlgorithmWorkbenchData();
  return <AlgorithmsWorkbench data={data} />;
}

export default function AlgorithmsPage() {
  return (
    <>
      <PageHeader
        title="Algorithmic Engine"
        crumbs={[{ label: "Safety", href: "/app" }, { label: "Algorithms Lab" }]}
        description="From-scratch implementations running on FoodTrace's live supply graph: Max-Flow Min-Cut, Johnson's + Fibonacci Heap, RSA-CRT + Merkle Trees, Aho-Corasick + KMP, Knapsack DP, and Radix Sort."
      />
      <Suspense fallback={<div className="h-[520px] animate-pulse rounded-2xl border border-border bg-card" />}>
        <Body />
      </Suspense>
    </>
  );
}

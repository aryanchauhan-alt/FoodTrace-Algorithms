"use client";

import { useState } from "react";
import { Cpu, KeyRound, Layers, Network } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { FlowNetworkPanel } from "@/features/algorithms/flow-network-panel";
import { CryptoStringPanel } from "@/features/algorithms/crypto-string-panel";
import { DpSortingPanel } from "@/features/algorithms/dp-sorting-panel";
import { ComplexityLabPanel } from "@/features/algorithms/complexity-lab-panel";
import type { AlgorithmWorkbenchData } from "@/services/algorithms";

export function AlgorithmsWorkbench({ data }: { data: AlgorithmWorkbenchData }) {
  const [tab, setTab] = useState("flow");

  return (
    <Tabs value={tab} onValueChange={setTab} className="grid gap-6">
      <TabsList className="h-auto flex-wrap justify-start gap-1 rounded-2xl border border-border bg-card/70 p-1.5">
        <TabsTrigger value="flow" className="gap-2 rounded-xl px-3.5 py-2">
          <Network className="size-4" /> 1 · Max-Flow, Johnson & Fib Heap
        </TabsTrigger>
        <TabsTrigger value="crypto" className="gap-2 rounded-xl px-3.5 py-2">
          <KeyRound className="size-4" /> 2 · RSA-CRT, Merkle & String Match
        </TabsTrigger>
        <TabsTrigger value="dp" className="gap-2 rounded-xl px-3.5 py-2">
          <Layers className="size-4" /> 3 · Knapsack DP, Scheduling & Radix
        </TabsTrigger>
        <TabsTrigger value="lab" className="gap-2 rounded-xl px-3.5 py-2">
          <Cpu className="size-4" /> Complexity Lab & Team Split
        </TabsTrigger>
      </TabsList>

      <TabsContent value="flow">
        <FlowNetworkPanel flowNodes={data.flowNodes} flowEdges={data.flowEdges} />
      </TabsContent>

      <TabsContent value="crypto">
        <CryptoStringPanel
          passports={data.passports}
          labCorpusText={data.labCorpusText}
          matcherPatterns={data.matcherPatterns}
        />
      </TabsContent>

      <TabsContent value="dp">
        <DpSortingPanel
          stockLots={data.stockLots}
          products={data.products}
          inspectionJobs={data.inspectionJobs}
          sortableLots={data.sortableLots}
        />
      </TabsContent>

      <TabsContent value="lab">
        <ComplexityLabPanel data={data} />
      </TabsContent>
    </Tabs>
  );
}

"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ProductionTabs({
  batches,
  factories,
  batchCount,
  factoryCount,
}: {
  batches: React.ReactNode;
  factories: React.ReactNode;
  batchCount: number;
  factoryCount: number;
}) {
  return (
    <Tabs defaultValue="batches">
      <TabsList className="mb-4">
        <TabsTrigger value="batches">Production batches ({batchCount})</TabsTrigger>
        <TabsTrigger value="factories">Factories ({factoryCount})</TabsTrigger>
      </TabsList>
      <TabsContent value="batches">{batches}</TabsContent>
      <TabsContent value="factories">{factories}</TabsContent>
    </Tabs>
  );
}

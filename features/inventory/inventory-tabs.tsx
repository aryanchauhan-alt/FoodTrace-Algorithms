"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function InventoryTabs({ stock, ledger }: { stock: React.ReactNode; ledger: React.ReactNode }) {
  return (
    <Tabs defaultValue="stock">
      <TabsList className="mb-4">
        <TabsTrigger value="stock">Stock on hand</TabsTrigger>
        <TabsTrigger value="ledger">Movement ledger</TabsTrigger>
      </TabsList>
      <TabsContent value="stock">{stock}</TabsContent>
      <TabsContent value="ledger">{ledger}</TabsContent>
    </Tabs>
  );
}

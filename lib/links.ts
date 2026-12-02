/** Canonical detail-page URLs. `null` means the module has no page yet (never render a dead link). */
export const href = {
  farm: (id: string) => `/app/farms/${id}`,
  supplier: (id: string) => `/app/suppliers/${id}`,
  ingredient: (id: string) => `/app/ingredients/${id}`,
  ingredientLot: (id: string) => `/app/ingredient-lots/${id}`,
  factory: (id: string) => `/app/production?factory=${id}`,
  batch: (id: string) => `/app/production/${id}`,
  product: (id: string) => `/app/products/${id}`,
  finishedLot: (id: string) => `/app/finished-lots/${id}`,
  qualityTest: (id: string) => `/app/quality/${id}`,
  warehouse: (id: string) => `/app/warehouses/${id}`,
  shipment: (id: string) => `/app/shipments/${id}`,
  retailer: (id: string) => `/app/retailers/${id}`,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  recall: (_id: string): string | null => "/app/recalls",
} as const;

export function hrefForRef(refType: string | null, id: string | null): string | null {
  if (!refType || !id) return null;
  switch (refType) {
    case "production_batch": return href.batch(id);
    case "quality_test": return href.qualityTest(id);
    case "shipment": return href.shipment(id);
    case "ingredient_lot": return href.ingredientLot(id);
    case "finished_lot": return href.finishedLot(id);
    case "recall": return href.recall(id);
    default: return null;
  }
}

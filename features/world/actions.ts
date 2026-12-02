"use server";

import { getContamination, getNodeDetail } from "@/services/world";
import type { NodeKind } from "@/features/world/types";

const KINDS = new Set<NodeKind>(["farm", "supplier", "factory", "warehouse", "retailer"]);
const UUID = /^[0-9a-f-]{36}$/i;

export async function loadNodeDetail(kind: string, id: string) {
  if (!KINDS.has(kind as NodeKind) || !UUID.test(id)) return null;
  return getNodeDetail(kind as NodeKind, id);
}

export async function loadContamination(lotId: string) {
  if (!UUID.test(lotId)) return null;
  return getContamination(lotId);
}

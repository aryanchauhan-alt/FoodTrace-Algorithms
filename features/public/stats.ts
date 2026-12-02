import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

export type PublicStats = {
  farms: number; suppliers: number; ingredient_lots: number; finished_lots: number;
  units_traced: number; retailers: number; quality_tests: number; shipments: number;
};

/** Aggregate, non-confidential counts for the public site. Cached for a few minutes. */
export async function getPublicStats(): Promise<PublicStats | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("public-stats");
  const { data, error } = await createPublicClient().rpc("public_stats");
  if (error || !data) return null;
  return data as PublicStats;
}

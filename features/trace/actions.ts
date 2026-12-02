"use server";
import { searchTrace } from "@/services/trace";

export async function runTraceSearch(q: string) {
  const query = q.trim();
  if (query.length < 2 || query.length > 60) return [];
  return searchTrace(query);
}

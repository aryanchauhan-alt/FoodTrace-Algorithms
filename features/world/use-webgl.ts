"use client";
import { useSyncExternalStore } from "react";

let cached: boolean | undefined;
const detect = () => {
  if (cached !== undefined) return cached;
  try { const c = document.createElement("canvas"); cached = !!(c.getContext("webgl2") || c.getContext("webgl")); }
  catch { cached = false; }
  return cached;
};
const subscribe = () => () => {};

/** true/false on the client once WebGL support is known; null during server rendering. */
export function useWebGL(): boolean | null {
  return useSyncExternalStore(subscribe, detect, () => null);
}

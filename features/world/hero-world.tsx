"use client";

import dynamic from "next/dynamic";
import { useReducedMotion } from "motion/react";
import type { Network } from "@/features/world/types";
import { useWebGL } from "@/features/world/use-webgl";

const Scene = dynamic(() => import("@/features/world/scene"), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-[#eef1e6]" />,
});

/** Public, self-rotating miniature of the live supply network (names only — no volumes or business data). */
export function HeroWorld({ network }: { network: Network }) {
  const reduce = useReducedMotion() ?? false;
  const ok = useWebGL();
  if (ok === false) return null;
  return (
    <div className="h-full w-full" aria-label="3D model of the FoodTrace supply network: farms, suppliers, factories, warehouses and shops connected by real routes" role="img">
      {ok && <Scene network={network} interactive={false} autoRotate reducedMotion={reduce} initialCamera={[-34, 24, 36]} />}
    </div>
  );
}

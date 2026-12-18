"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { DateFilterBar } from "@/components/data/date-filter";
import {
  parseDateRangeParams,
  type DatePresetKey,
  type DateRangeValue,
} from "@/lib/date-filter";

const OVERVIEW_PRESETS: Exclude<DatePresetKey, "custom">[] = ["all", "today", "7d", "30d", "90d", "180d", "365d"];

export function RangeFilter({ defaultPreset = "90d" }: { defaultPreset?: Exclude<DatePresetKey, "custom"> }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();

  const value = useMemo(
    () =>
      parseDateRangeParams(
        {
          range: params.get("range"),
          from: params.get("from"),
          to: params.get("to"),
        },
        defaultPreset,
      ),
    [params, defaultPreset],
  );

  const handleChange = useCallback(
    (next: DateRangeValue) => {
      const nextParams = new URLSearchParams(params.toString());
      nextParams.set("range", next.preset);
      if (next.preset === "custom") {
        if (next.from) nextParams.set("from", next.from);
        else nextParams.delete("from");
        if (next.to) nextParams.set("to", next.to);
        else nextParams.delete("to");
      } else {
        nextParams.delete("from");
        nextParams.delete("to");
      }
      const qs = nextParams.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );

  return <DateFilterBar value={value} onChange={handleChange} quickPresets={OVERVIEW_PRESETS} compact />;
}

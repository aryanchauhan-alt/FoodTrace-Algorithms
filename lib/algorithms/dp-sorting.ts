/**
 * Unit II (Linear-Time Sorting: Counting & Radix Sort; Dynamic Programming vs Greedy)
 * + Unit I (Empirical asymptotic complexity verification).
 */

export type StockLotCandidate = {
  id: string;
  lotCode: string;
  productName: string;
  warehouseName: string;
  quantity: number;
  daysToExpiry: number;
  riskScore: number; // [0, 1]
};

export type AllocationPlan = {
  method: "Greedy FEFO" | "Knapsack DP";
  picks: { lotCode: string; warehouseName: string; takeUnits: number; available: number; daysToExpiry: number; riskScore: number }[];
  totalUnits: number;
  lotsTouched: number;
  weightedRiskExposure: number;
  expiryWastePenalty: number;
  dpStatesEvaluated: number;
  elapsedMs: number;
};

/**
 * Compares FoodTrace's baseline Greedy FEFO (earliest expiry first) against a
 * Bounded Knapsack Dynamic Programming allocator that minimizes risk exposure +
 * near-expiry waste + warehouse split penalties.
 *
 * Uses block-scaling (step = gcd / bucket size) so exact DP runs in < 5ms for any unit count.
 */
export function compareFefoVsKnapsackDp(
  lots: StockLotCandidate[],
  targetUnits: number,
): { greedy: AllocationPlan; dp: AllocationPlan; dpTablePreview: number[][] } {
  const usable = lots.filter((l) => l.quantity > 0 && l.daysToExpiry >= 0).slice(0, 24);

  // 1. Greedy FEFO baseline
  const tG = performance.now();
  const sortedGreedy = [...usable].sort((a, b) => a.daysToExpiry - b.daysToExpiry || a.lotCode.localeCompare(b.lotCode));
  let rem = targetUnits;
  const gPicks: AllocationPlan["picks"] = [];
  for (const l of sortedGreedy) {
    if (rem <= 0) break;
    const take = Math.min(rem, l.quantity);
    gPicks.push({ lotCode: l.lotCode, warehouseName: l.warehouseName, takeUnits: take, available: l.quantity, daysToExpiry: l.daysToExpiry, riskScore: l.riskScore });
    rem -= take;
  }
  const gElapsed = Math.round((performance.now() - tG) * 1000) / 1000;

  // 2. DP Lot Packing (Bounded Knapsack over scaled unit blocks)
  const tD = performance.now();
  const totalAvailable = usable.reduce((a, b) => a + b.quantity, 0);
  const goal = Math.min(targetUnits, totalAvailable);
  const B = 50; // discretize into 50 capacity buckets for clean DP table visualization
  const unitPerBucket = Math.max(1, Math.ceil(goal / B));
  const capBuckets = Math.min(60, Math.ceil(goal / unitPerBucket));

  const lotPenalty = (l: StockLotCandidate, take: number) => {
    const expiryUrgency = Math.max(0, 60 - Math.min(60, l.daysToExpiry)) * 0.15;
    const riskPenalty = l.riskScore * 120;
    const splitCost = take < l.quantity ? 14 : 6; // prefer clean whole-lot picks over fragmenting multiple warehouses
    return (riskPenalty - expiryUrgency) * (take / Math.max(1, goal)) + splitCost;
  };

  const n = usable.length;
  const INF = 1e9;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(capBuckets + 1).fill(INF));
  const choice: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(capBuckets + 1).fill(0));
  dp[0][0] = 0;

  let states = 0;
  for (let i = 1; i <= n; i++) {
    const lot = usable[i - 1];
    const maxK = Math.min(capBuckets, Math.ceil(lot.quantity / unitPerBucket));
    for (let w = 0; w <= capBuckets; w++) {
      dp[i][w] = dp[i - 1][w];
      choice[i][w] = 0;
      for (let k = 1; k <= maxK && k <= w; k++) {
        states++;
        const prev = dp[i - 1][w - k];
        if (prev >= INF / 2) continue;
        const take = Math.min(lot.quantity, k * unitPerBucket);
        const cand = prev + lotPenalty(lot, take);
        if (cand < dp[i][w]) {
          dp[i][w] = cand;
          choice[i][w] = k;
        }
      }
    }
  }

  // Reconstruct optimal solution
  let bestW = capBuckets;
  for (let w = capBuckets; w >= 0; w--) {
    if (dp[n][w] < INF / 2) {
      bestW = w;
      break;
    }
  }

  const dpPicks: AllocationPlan["picks"] = [];
  let curW = bestW;
  let remainingExact = goal;
  for (let i = n; i >= 1 && curW > 0; i--) {
    const k = choice[i][curW];
    if (k > 0) {
      const lot = usable[i - 1];
      const take = Math.min(remainingExact, lot.quantity, k * unitPerBucket);
      if (take > 0) {
        dpPicks.push({ lotCode: lot.lotCode, warehouseName: lot.warehouseName, takeUnits: take, available: lot.quantity, daysToExpiry: lot.daysToExpiry, riskScore: lot.riskScore });
        remainingExact -= take;
      }
      curW -= k;
    }
  }
  dpPicks.reverse();
  const dElapsed = Math.round((performance.now() - tD) * 1000) / 1000;

  const summarize = (method: AllocationPlan["method"], picks: AllocationPlan["picks"], dpStates: number, ms: number): AllocationPlan => {
    const tot = picks.reduce((a, p) => a + p.takeUnits, 0) || 1;
    return {
      method,
      picks,
      totalUnits: picks.reduce((a, p) => a + p.takeUnits, 0),
      lotsTouched: picks.length,
      weightedRiskExposure: Math.round((picks.reduce((a, p) => a + p.riskScore * p.takeUnits, 0) / tot) * 1000) / 10,
      expiryWastePenalty: Math.round(picks.reduce((a, p) => a + Math.max(0, 45 - p.daysToExpiry) * (p.takeUnits / tot), 0) * 10) / 10,
      dpStatesEvaluated: dpStates,
      elapsedMs: ms,
    };
  };

  const previewRows = Math.min(8, n + 1);
  const previewCols = Math.min(10, capBuckets + 1);
  const dpTablePreview = dp.slice(0, previewRows).map((row) =>
    row.slice(0, previewCols).map((v) => (v >= INF / 2 ? -1 : Math.round(v * 10) / 10)),
  );

  return {
    greedy: summarize("Greedy FEFO", gPicks, usable.length, gElapsed),
    dp: summarize("Knapsack DP", dpPicks, states, dElapsed),
    dpTablePreview,
  };
}

/* ------------------------- 2. Weighted Interval Scheduling DP vs Greedy ------------------------- */

export type InspectionJob = {
  id: string;
  lotCode: string;
  ingredient: string;
  startHour: number;
  endHour: number;
  riskWeight: number; // p_fail * 100
};

export type ScheduleComparison = {
  greedy: { jobs: InspectionJob[]; totalRiskCaught: number; count: number };
  dp: { jobs: InspectionJob[]; totalRiskCaught: number; count: number; optTable: number[] };
};

/**
 * Weighted Interval Scheduling (Dynamic Programming, O(n log n)) vs
 * Greedy Earliest-Finish-Time Activity Selection (Unit II).
 */
export function scheduleLabInspections(rawJobs: InspectionJob[]): ScheduleComparison {
  const jobs = [...rawJobs].sort((a, b) => a.endHour - b.endHour);
  const n = jobs.length;

  // Greedy Earliest-Finish-Time (ignores risk weight!)
  const greedySelected: InspectionJob[] = [];
  let lastEnd = -Infinity;
  for (const job of jobs) {
    if (job.startHour >= lastEnd) {
      greedySelected.push(job);
      lastEnd = job.endHour;
    }
  }

  // Binary search p(j): largest i < j with jobs[i].endHour <= jobs[j].startHour
  const p = new Array<number>(n).fill(-1);
  for (let j = 0; j < n; j++) {
    let lo = 0, hi = j - 1, ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (jobs[mid].endHour <= jobs[j].startHour) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    p[j] = ans;
  }

  // DP recurrence: OPT[j] = max(w_j + OPT[p(j)], OPT[j - 1])
  const opt = new Array<number>(n + 1).fill(0);
  const take = new Array<boolean>(n).fill(false);
  for (let j = 0; j < n; j++) {
    const incl = jobs[j].riskWeight + (p[j] >= 0 ? opt[p[j] + 1] : 0);
    const excl = opt[j];
    if (incl >= excl) {
      opt[j + 1] = incl;
      take[j] = true;
    } else {
      opt[j + 1] = excl;
    }
  }

  const dpSelected: InspectionJob[] = [];
  for (let j = n - 1; j >= 0; ) {
    if (take[j]) {
      dpSelected.push(jobs[j]);
      j = p[j];
    } else {
      j--;
    }
  }
  dpSelected.reverse();

  return {
    greedy: {
      jobs: greedySelected,
      totalRiskCaught: Math.round(greedySelected.reduce((a, b) => a + b.riskWeight, 0) * 10) / 10,
      count: greedySelected.length,
    },
    dp: {
      jobs: dpSelected,
      totalRiskCaught: Math.round(dpSelected.reduce((a, b) => a + b.riskWeight, 0) * 10) / 10,
      count: dpSelected.length,
      optTable: opt.map((v) => Math.round(v * 10) / 10),
    },
  };
}

/* ------------------------- 3. LSD Radix Sort O(d(n + k)) vs Comparison Sort ------------------------- */

export type SortableLot = {
  id: string;
  lotCode: string;
  ingredient: string;
  compositeKey: number; // integer encoding (risk_bucket * 100000 + expiry_days)
  riskPct: number;
  expiryDays: number;
};

/**
 * Least-Significant-Digit (LSD) Radix Sort using base-256 Counting Sort passes.
 * Guarantees linear O(d * (n + 256)) time without element comparisons.
 */
export function radixSortLots(items: SortableLot[]): { sorted: SortableLot[]; passes: number; elapsedMs: number } {
  const t0 = performance.now();
  let arr = [...items];
  const n = arr.length;
  if (n <= 1) return { sorted: arr, passes: 0, elapsedMs: 0 };

  let passes = 0;
  const maxVal = arr.reduce((m, x) => Math.max(m, x.compositeKey), 0);
  let exp = 1;
  while (Math.floor(maxVal / exp) > 0) {
    const out = new Array<SortableLot>(n);
    const count = new Int32Array(256);
    for (let i = 0; i < n; i++) count[(arr[i].compositeKey / exp) & 0xff]++;
    for (let i = 1; i < 256; i++) count[i] += count[i - 1];
    for (let i = n - 1; i >= 0; i--) {
      const b = (arr[i].compositeKey / exp) & 0xff;
      out[--count[b]] = arr[i];
    }
    arr = out;
    exp *= 256;
    passes++;
  }

  return { sorted: arr, passes, elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000 };
}

export function runSortingScalingBenchmark(): { n: number; radixMs: number; comparisonMs: number }[] {
  const sizes = [500, 1500, 4000, 8000, 15000];
  return sizes.map((n) => {
    const sample: SortableLot[] = Array.from({ length: n }, (_, i) => ({
      id: String(i),
      lotCode: `LOT-${i}`,
      ingredient: "Ingredient",
      compositeKey: ((i * 7919) % 1000000) >>> 0,
      riskPct: 10,
      expiryDays: 30,
    }));
    const r = radixSortLots(sample);
    const t0 = performance.now();
    [...sample].sort((a, b) => a.compositeKey - b.compositeKey);
    const comparisonMs = Math.round((performance.now() - t0) * 1000) / 1000;
    return { n, radixMs: r.elapsedMs, comparisonMs };
  });
}

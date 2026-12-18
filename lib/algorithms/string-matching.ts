/**
 * Unit IV (String Matching Algorithms: Naive, Rabin-Karp, Finite Automata, KMP)
 * + Beyond-Syllabus (Aho-Corasick Multi-Pattern Automaton)
 * + Unit II (Levenshtein Edit-Distance DP for noisy OCR / lab report typos).
 */

export type MatchHit = { pattern: string; index: number; length: number; category?: string };

export type MatcherBenchmark = {
  algorithm: "Naive" | "Rabin-Karp" | "KMP" | "Finite Automaton" | "Aho-Corasick";
  complexity: string;
  comparisons: number;
  spuriousHits: number;
  matchesFound: number;
  elapsedMs: number;
};

/* ------------------------- 1. Naive Matcher O(nm) ------------------------- */

export function searchNaive(text: string, pattern: string): { hits: number[]; comparisons: number; elapsedMs: number } {
  const t0 = performance.now();
  const n = text.length, m = pattern.length;
  const hits: number[] = [];
  let comparisons = 0;
  if (m === 0 || m > n) return { hits, comparisons, elapsedMs: 0 };

  for (let i = 0; i <= n - m; i++) {
    let j = 0;
    while (j < m) {
      comparisons++;
      if (text[i + j] !== pattern[j]) break;
      j++;
    }
    if (j === m) hits.push(i);
  }
  return { hits, comparisons, elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000 };
}

/* ------------------------- 2. Rabin-Karp O(n + m) expected ------------------------- */

export function searchRabinKarp(text: string, pattern: string): {
  hits: number[]; comparisons: number; spuriousHits: number; elapsedMs: number;
} {
  const t0 = performance.now();
  const n = text.length, m = pattern.length;
  const hits: number[] = [];
  let comparisons = 0;
  let spuriousHits = 0;
  if (m === 0 || m > n) return { hits, comparisons, spuriousHits, elapsedMs: 0 };

  const base = 256;
  const mod = 1000000007;
  let h = 1;
  for (let i = 0; i < m - 1; i++) h = (h * base) % mod;

  let pHash = 0;
  let tHash = 0;
  for (let i = 0; i < m; i++) {
    pHash = (base * pHash + pattern.charCodeAt(i)) % mod;
    tHash = (base * tHash + text.charCodeAt(i)) % mod;
  }

  for (let i = 0; i <= n - m; i++) {
    comparisons++;
    if (pHash === tHash) {
      let match = true;
      for (let j = 0; j < m; j++) {
        comparisons++;
        if (text[i + j] !== pattern[j]) {
          match = false;
          break;
        }
      }
      if (match) hits.push(i);
      else spuriousHits++;
    }
    if (i < n - m) {
      tHash = (base * (tHash - text.charCodeAt(i) * h) + text.charCodeAt(i + m)) % mod;
      if (tHash < 0) tHash += mod;
    }
  }
  return { hits, comparisons, spuriousHits, elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000 };
}

/* ------------------------- 3. Knuth-Morris-Pratt (KMP) O(n + m) ------------------------- */

export function computeKmpPrefix(pattern: string): number[] {
  const m = pattern.length;
  const pi = new Array<number>(m).fill(0);
  let k = 0;
  for (let q = 1; q < m; q++) {
    while (k > 0 && pattern[k] !== pattern[q]) k = pi[k - 1];
    if (pattern[k] === pattern[q]) k++;
    pi[q] = k;
  }
  return pi;
}

export function searchKmp(text: string, pattern: string): {
  hits: number[]; pi: number[]; comparisons: number; elapsedMs: number;
} {
  const t0 = performance.now();
  const n = text.length, m = pattern.length;
  const hits: number[] = [];
  if (m === 0 || m > n) return { hits, pi: [], comparisons: 0, elapsedMs: 0 };

  const pi = computeKmpPrefix(pattern);
  let q = 0;
  let comparisons = 0;
  for (let i = 0; i < n; i++) {
    while (q > 0) {
      comparisons++;
      if (pattern[q] === text[i]) break;
      q = pi[q - 1];
    }
    comparisons++;
    if (pattern[q] === text[i]) q++;
    if (q === m) {
      hits.push(i - m + 1);
      q = pi[q - 1];
    }
  }
  return { hits, pi, comparisons, elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000 };
}

/* ------------------------- 4. Finite Automaton Matcher O(n + m*|Sigma|) ------------------------- */

export function searchFiniteAutomaton(text: string, pattern: string): {
  hits: number[]; comparisons: number; states: number; elapsedMs: number;
} {
  const t0 = performance.now();
  const m = pattern.length;
  const hits: number[] = [];
  if (m === 0 || m > text.length) return { hits, comparisons: 0, states: 0, elapsedMs: 0 };

  const alphabet = [...new Set([...pattern, ...text])];
  const delta: Map<string, number>[] = Array.from({ length: m + 1 }, () => new Map());

  for (let q = 0; q <= m; q++) {
    for (const a of alphabet) {
      let k = Math.min(m, q + 1);
      const pqA = pattern.slice(0, q) + a;
      while (k > 0 && !pqA.endsWith(pattern.slice(0, k))) k--;
      delta[q].set(a, k);
    }
  }

  let q = 0;
  let comparisons = 0;
  for (let i = 0; i < text.length; i++) {
    q = delta[q].get(text[i]) ?? 0;
    comparisons++;
    if (q === m) hits.push(i - m + 1);
  }
  return { hits, comparisons, states: m + 1, elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000 };
}

/* ------------------------- 5. Aho-Corasick Multi-Pattern Automaton ------------------------- */

type AcNode = {
  next: Map<string, number>;
  fail: number;
  outputs: { pattern: string; category: string }[];
};

export type AhoCorasickResult = {
  hits: MatchHit[];
  trieStates: number;
  transitions: number;
  elapsedMs: number;
};

/**
 * Aho-Corasick Automaton: builds a Trie + BFS KMP-style failure links so ALL hazard,
 * allergen, and lot-code patterns are detected simultaneously in O(N + sum|P| + Z).
 */
export function searchAhoCorasick(
  text: string,
  patterns: { pattern: string; category: string }[],
): AhoCorasickResult {
  const t0 = performance.now();
  const lowerText = text.toLowerCase();
  const nodes: AcNode[] = [{ next: new Map(), fail: 0, outputs: [] }];

  for (const entry of patterns) {
    const p = entry.pattern.trim().toLowerCase();
    if (!p) continue;
    let cur = 0;
    for (const ch of p) {
      if (!nodes[cur].next.has(ch)) {
        nodes[cur].next.set(ch, nodes.length);
        nodes.push({ next: new Map(), fail: 0, outputs: [] });
      }
      cur = nodes[cur].next.get(ch)!;
    }
    nodes[cur].outputs.push({ pattern: entry.pattern, category: entry.category });
  }

  // BFS to wire failure links
  const queue: number[] = [];
  for (const [, nxt] of nodes[0].next) {
    nodes[nxt].fail = 0;
    queue.push(nxt);
  }
  while (queue.length) {
    const r = queue.shift()!;
    for (const [ch, u] of nodes[r].next) {
      let f = nodes[r].fail;
      while (f !== 0 && !nodes[f].next.has(ch)) f = nodes[f].fail;
      nodes[u].fail = nodes[f].next.get(ch) ?? 0;
      if (nodes[u].fail === u) nodes[u].fail = 0;
      nodes[u].outputs = [...nodes[u].outputs, ...nodes[nodes[u].fail].outputs];
      queue.push(u);
    }
  }

  // Single linear scan
  const hits: MatchHit[] = [];
  let state = 0;
  let transitions = 0;
  for (let i = 0; i < lowerText.length; i++) {
    const ch = lowerText[i];
    while (state !== 0 && !nodes[state].next.has(ch)) {
      state = nodes[state].fail;
      transitions++;
    }
    state = nodes[state].next.get(ch) ?? 0;
    transitions++;
    for (const out of nodes[state].outputs) {
      hits.push({
        pattern: out.pattern,
        category: out.category,
        index: i - out.pattern.length + 1,
        length: out.pattern.length,
      });
    }
  }

  return {
    hits,
    trieStates: nodes.length,
    transitions,
    elapsedMs: Math.round((performance.now() - t0) * 1000) / 1000,
  };
}

/* ------------------------- 6. Levenshtein Edit Distance DP ------------------------- */

export function editDistanceDP(a: string, b: string): { distance: number; matrix: number[][] } {
  const s1 = a.toLowerCase(), s2 = b.toLowerCase();
  const m = s1.length, n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return { distance: dp[m][n], matrix: dp };
}

/** Runs all 5 string matchers over `text` for all patterns so the UI can compare total cost fairly. */
export function benchmarkStringMatchers(
  text: string,
  patterns: { pattern: string; category: string }[],
): { benchmarks: MatcherBenchmark[]; kmpSample: { pattern: string; pi: number[] }; acResult: AhoCorasickResult } {
  const lowerText = text.toLowerCase();
  const cleanPatterns = patterns.map((p) => p.pattern.trim()).filter(Boolean);
  const samplePattern = cleanPatterns[0] ?? "salmonella";

  let naiveCmp = 0, naiveHits = 0, naiveMs = 0;
  let rkCmp = 0, rkHits = 0, rkSpur = 0, rkMs = 0;
  let kmpCmp = 0, kmpHits = 0, kmpMs = 0;
  let faCmp = 0, faHits = 0, faMs = 0;

  for (const pat of cleanPatterns) {
    const pLow = pat.toLowerCase();
    const rN = searchNaive(lowerText, pLow);
    naiveCmp += rN.comparisons; naiveHits += rN.hits.length; naiveMs += rN.elapsedMs;

    const rR = searchRabinKarp(lowerText, pLow);
    rkCmp += rR.comparisons; rkHits += rR.hits.length; rkSpur += rR.spuriousHits; rkMs += rR.elapsedMs;

    const rK = searchKmp(lowerText, pLow);
    kmpCmp += rK.comparisons; kmpHits += rK.hits.length; kmpMs += rK.elapsedMs;

    const rF = searchFiniteAutomaton(lowerText, pLow);
    faCmp += rF.comparisons; faHits += rF.hits.length; faMs += rF.elapsedMs;
  }

  const ac = searchAhoCorasick(text, patterns);
  const kmpSample = { pattern: samplePattern, pi: computeKmpPrefix(samplePattern.toLowerCase()) };

  const benchmarks: MatcherBenchmark[] = [
    { algorithm: "Naive", complexity: "O(k * n * m)", comparisons: naiveCmp, spuriousHits: 0, matchesFound: naiveHits, elapsedMs: Math.round(naiveMs * 1000) / 1000 },
    { algorithm: "Rabin-Karp", complexity: "O(k * (n + m))", comparisons: rkCmp, spuriousHits: rkSpur, matchesFound: rkHits, elapsedMs: Math.round(rkMs * 1000) / 1000 },
    { algorithm: "KMP", complexity: "O(k * (n + m))", comparisons: kmpCmp, spuriousHits: 0, matchesFound: kmpHits, elapsedMs: Math.round(kmpMs * 1000) / 1000 },
    { algorithm: "Finite Automaton", complexity: "O(k * (n + m|Σ|))", comparisons: faCmp, spuriousHits: 0, matchesFound: faHits, elapsedMs: Math.round(faMs * 1000) / 1000 },
    { algorithm: "Aho-Corasick", complexity: "O(n + Σ|P| + z)", comparisons: ac.transitions, spuriousHits: 0, matchesFound: ac.hits.length, elapsedMs: ac.elapsedMs },
  ];

  return { benchmarks, kmpSample, acResult: ac };
}

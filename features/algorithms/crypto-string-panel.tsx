"use client";

import { useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertOctagon, CheckCircle2, KeyRound, Search, ShieldAlert, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { selectClass } from "@/components/forms/form-dialog";
import { ChartTooltip, axisProps } from "@/components/charts/chart-kit";
import { buildMerklePassport, verifyMerkleInclusion } from "@/lib/algorithms/crypto-merkle";
import { benchmarkStringMatchers, editDistanceDP } from "@/lib/algorithms/string-matching";
import type { PassportSeed } from "@/services/algorithms";
import { cn } from "@/lib/utils";

const BADGE_STYLE: Record<string, string> = {
  Pathogen: "bg-critical/20 text-critical border-critical/40",
  "Heavy Metal": "bg-critical/20 text-critical border-critical/40",
  Mycotoxin: "bg-warning/20 text-warning border-warning/40",
  Allergen: "bg-amber-500/20 text-amber-300 border-amber-400/40",
  Verdict: "bg-red-500/20 text-red-300 border-red-400/40",
  "Lot Code": "bg-primary/20 text-primary border-primary/40",
};

export function CryptoStringPanel({
  passports,
  labCorpusText,
  matcherPatterns,
}: {
  passports: PassportSeed[];
  labCorpusText: string;
  matcherPatterns: { pattern: string; category: string }[];
}) {
  const [selectedId, setSelectedId] = useState(passports[0]?.id ?? "");
  const [primeBits, setPrimeBits] = useState<64 | 128 | 256>(128);
  const [tamperOn, setTamperOn] = useState(false);
  const [tamperText, setTamperText] = useState("TAMPERED-ORIGIN-DISTRICT");

  const [corpus, setCorpus] = useState(labCorpusText);
  const [ocrToken, setOcrToken] = useState("Salmnella");
  const [targetHazard, setTargetHazard] = useState("Salmonella");

  const activeSeed = useMemo(
    () => passports.find((p) => p.id === selectedId) ?? passports[0],
    [passports, selectedId],
  );

  const merkle = useMemo(() => {
    const claims = activeSeed?.claims ?? [
      { label: "Finished Lot", value: "FL-2026-0001" },
      { label: "Product", value: "Basmati Pulao Kit" },
      { label: "Origin", value: "Karnal (Organic)" },
      { label: "Quality", value: "Certified" },
    ];
    return buildMerklePassport(claims, primeBits, tamperOn ? 0 : undefined, tamperOn ? tamperText : undefined);
  }, [activeSeed, primeBits, tamperOn, tamperText]);

  const inclusionValid = useMemo(() => {
    const leaf = merkle.leaves[merkle.sampleProof.leafIndex];
    if (!leaf) return false;
    return verifyMerkleInclusion(leaf.hash, merkle.sampleProof.steps, merkle.root);
  }, [merkle]);

  const crtCompareChart = useMemo(() => {
    const bits: (64 | 128 | 192)[] = [64, 128, 192];
    const claims = activeSeed?.claims ?? [{ label: "Lot", value: "FL-2026" }];
    return bits.map((b) => {
      const p = buildMerklePassport(claims, b);
      return { bits: `${b * 2}-bit RSA`, "CRT-RSA (ms)": p.crtMs, "Standard m^d mod n (ms)": p.standardMs };
    });
  }, [activeSeed]);

  const matcher = useMemo(
    () => benchmarkStringMatchers(corpus, matcherPatterns),
    [corpus, matcherPatterns],
  );

  const editDp = useMemo(
    () => editDistanceDP(ocrToken, targetHazard),
    [ocrToken, targetHazard],
  );

  // Build highlighted segments from Aho-Corasick hits
  const highlightedCorpus = useMemo(() => {
    const preview = corpus.slice(0, 1400);
    const hits = matcher.acResult.hits
      .filter((h) => h.index >= 0 && h.index + h.length <= preview.length)
      .sort((a, b) => a.index - b.index || b.length - a.length);

    const parts: { text: string; category?: string }[] = [];
    let cursor = 0;
    for (const h of hits) {
      if (h.index < cursor) continue;
      if (h.index > cursor) parts.push({ text: preview.slice(cursor, h.index) });
      parts.push({ text: preview.slice(h.index, h.index + h.length), category: h.category });
      cursor = h.index + h.length;
    }
    if (cursor < preview.length) parts.push({ text: preview.slice(cursor) });
    return parts;
  }, [corpus, matcher.acResult.hits]);

  return (
    <div className="grid gap-6">
      {/* Section 1: RSA-CRT + Merkle Tree Provenance */}
      <section className="rounded-2xl border border-border bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow">Unit IV RSA-CRT Signatures + Merkle Provenance Tree</p>
            <h2 className="mt-1 font-heading text-xl">Cryptographic Product Passport & Tamper Detection</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Pure BigInt Extended GCD, Miller-Rabin, Modular Exponentiation & Garner&apos;s CRT signing over SHA-256 Merkle Roots.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Select finished lot"
              className={selectClass}
              value={selectedId}
              onChange={(e) => setSelectedId(e.target.value)}
            >
              {passports.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.lotCode} · {p.productName}
                </option>
              ))}
            </select>
            <select
              aria-label="Key bit strength"
              className={selectClass}
              value={primeBits}
              onChange={(e) => setPrimeBits(Number(e.target.value) as 64 | 128 | 256)}
            >
              <option value={64}>128-bit RSA</option>
              <option value={128}>256-bit RSA</option>
              <option value={256}>512-bit RSA</option>
            </select>
          </div>
        </div>

        {/* Verification Status Banner + Tamper Controls */}
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="grid gap-4">
            <div
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 transition-colors",
                merkle.verified
                  ? "border-success/40 bg-success/10 text-success"
                  : "border-critical/60 bg-critical/10 text-critical",
              )}
            >
              <div className="flex items-center gap-3">
                {merkle.verified ? <ShieldCheck className="size-7 shrink-0" /> : <AlertOctagon className="size-7 shrink-0" />}
                <div>
                  <p className="font-heading text-lg">
                    {merkle.verified ? "RSA-CRT Signature VALID · Authentic Supply Lineage" : "TAMPER DETECTED · RSA Signature Mismatch!"}
                  </p>
                  <p className="font-mono text-[11px] opacity-85">
                    Merkle Root: {merkle.root.slice(0, 28)}… · Inclusion Proof: {inclusionValid ? "Valid O(log n)" : "Failed"}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant={tamperOn ? "secondary" : "destructive"}
                onClick={() => setTamperOn((t) => !t)}
              >
                {tamperOn ? "Restore Authentic Claim" : "Simulate 1-Byte Tamper"}
              </Button>
            </div>

            {tamperOn && (
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-critical/40 bg-critical/5 p-3 text-xs">
                <span className="font-semibold text-critical">Altered Leaf #0 ({merkle.leaves[0]?.label}):</span>
                <Input
                  value={tamperText}
                  onChange={(e) => setTamperText(e.target.value)}
                  className="h-8 max-w-xs font-mono text-xs"
                />
                <span className="text-muted-foreground">Watch the hash cascade turn red up to the Root!</span>
              </div>
            )}

            {/* Visual Merkle Tree Diagram */}
            <div className="rounded-xl border border-border bg-[#070c0a] p-4">
              <p className="mb-3 text-xs font-semibold text-muted-foreground">
                Merkle Tree ({merkle.leaves.length} Provenance Leaves → {merkle.levels.length} Levels · Proof Siblings Highlighted)
              </p>
              <div className="grid gap-4">
                {[...merkle.levels].reverse().map((lvl) => (
                  <div key={lvl.level} className="flex flex-wrap justify-center gap-2">
                    {lvl.nodes.map((node, idx) => {
                      const isRoot = lvl.level === merkle.levels.length - 1;
                      const isProofSibling = merkle.sampleProof.steps.some(
                        (s) => s.level === lvl.level && s.siblingHash === node.hash,
                      );
                      const isTamperedPath = tamperOn && idx === 0;
                      return (
                        <div
                          key={`${lvl.level}-${idx}`}
                          className={cn(
                            "min-w-[130px] max-w-[200px] rounded-lg border px-2.5 py-2 text-center font-mono text-[10px]",
                            isTamperedPath
                              ? "border-critical bg-critical/15 text-critical"
                              : isRoot
                                ? "border-primary bg-primary/15 text-primary shadow-[0_0_20px_-6px_var(--glow)]"
                                : isProofSibling
                                  ? "border-emerald-400/60 bg-emerald-500/10 text-emerald-300"
                                  : "border-border bg-card text-muted-foreground",
                          )}
                        >
                          <p className="text-[9px] uppercase tracking-wider opacity-75">
                            {isRoot ? "Merkle Root" : lvl.level === 0 ? node.label : `Hash L${lvl.level}`}
                          </p>
                          <p className="mt-0.5 truncate">{node.hash.slice(0, 14)}…</p>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RSA-CRT Parameters + CRT vs Standard Chart */}
          <div className="grid gap-4">
            <div className="rounded-xl border border-border bg-muted/30 p-4 font-mono text-[11px]">
              <p className="mb-2 flex items-center gap-1.5 font-sans text-xs font-semibold text-primary">
                <KeyRound className="size-3.5" /> RSA-CRT Parameters ({merkle.keys.bitLength}-bit)
              </p>
              <div className="grid gap-1 text-muted-foreground">
                <p className="truncate"><span className="text-foreground">p:</span> 0x{merkle.keys.p}</p>
                <p className="truncate"><span className="text-foreground">q:</span> 0x{merkle.keys.q}</p>
                <p className="truncate"><span className="text-foreground">n = p·q:</span> 0x{merkle.keys.n}</p>
                <p className="truncate"><span className="text-foreground">dp = d mod (p-1):</span> 0x{merkle.keys.dp}</p>
                <p className="truncate"><span className="text-foreground">dq = d mod (q-1):</span> 0x{merkle.keys.dq}</p>
                <p className="truncate"><span className="text-foreground">qInv = q⁻¹ mod p:</span> 0x{merkle.keys.qInv}</p>
                <p className="truncate"><span className="text-foreground">sig:</span> 0x{merkle.signatureHex}</p>
              </div>
            </div>

            <div className="h-52 min-w-0 rounded-xl border border-border bg-muted/20 p-3">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Garner&apos;s CRT Signing vs Standard m^d mod n</p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={crtCompareChart}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="bits" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<ChartTooltip valueSuffix=" ms" />} />
                  <Bar dataKey="CRT-RSA (ms)" fill="#c6f432" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Standard m^d mod n (ms)" fill="#5a8bcc" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: String Matching Arena (Naive, Rabin-Karp, KMP, FA, Aho-Corasick + Edit Distance DP) */}
      <section className="rounded-2xl border border-border bg-card/80 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <p className="eyebrow">Unit IV String Matching + Beyond-Syllabus Aho-Corasick & Edit Distance DP</p>
            <h2 className="mt-1 font-heading text-xl">Lab Report & Allergen Multi-Pattern Scanner</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Simultaneously matches {matcherPatterns.length} hazard, allergen & lot-code patterns across live FoodTrace quality tests in one linear pass.
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              setCorpus(
                `[LAB-COFA-992] Lot IL-2026-0144 Turmeric Powder | Heavy Metal Lead: 18.4 mg/kg (FAIL > 10.0) | Salmonella: Negative | Allergen trace: Mustard.\n` +
                  labCorpusText,
              )
            }
          >
            <Sparkles className="size-3.5" /> Inject Contaminated Turmeric Sample
          </Button>
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-2">
          {/* Left: Live Highlighted Corpus + Editable Text */}
          <div className="grid gap-3">
            <label className="text-xs font-medium text-muted-foreground">
              Live FoodTrace Lab Notes & Allergen Corpus (editable for live demo):
            </label>
            <textarea
              value={corpus}
              onChange={(e) => setCorpus(e.target.value)}
              rows={5}
              className="w-full rounded-xl border border-border bg-background/80 p-3 font-mono text-xs focus:border-primary focus:outline-none"
            />
            <div className="max-h-56 overflow-y-auto rounded-xl border border-border bg-[#070c0a] p-3 font-mono text-xs leading-relaxed">
              {highlightedCorpus.map((seg, i) =>
                seg.category ? (
                  <mark
                    key={i}
                    className={cn("mx-0.5 rounded border px-1 py-0.5 font-semibold", BADGE_STYLE[seg.category] ?? "bg-primary/20 text-primary")}
                    title={seg.category}
                  >
                    {seg.text}
                  </mark>
                ) : (
                  <span key={i} className="text-muted-foreground">{seg.text}</span>
                ),
              )}
            </div>
            <div className="flex flex-wrap gap-2 text-[11px]">
              <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                Aho-Corasick Trie States: <strong className="font-mono text-primary">{matcher.acResult.trieStates}</strong>
              </span>
              <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                Total Matches: <strong className="font-mono text-success">{matcher.acResult.hits.length}</strong>
              </span>
              <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                Transitions: <strong className="font-mono">{matcher.acResult.transitions}</strong>
              </span>
            </div>
          </div>

          {/* Right: Algorithm Comparison Chart + KMP Pi Table + Levenshtein DP */}
          <div className="grid gap-4">
            <div className="h-52 min-w-0 rounded-xl border border-border bg-muted/20 p-3">
              <p className="mb-1 text-xs font-medium text-muted-foreground">Character Comparisons Across {matcherPatterns.length} Patterns</p>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={matcher.benchmarks}>
                  <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
                  <XAxis dataKey="algorithm" {...axisProps} />
                  <YAxis {...axisProps} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="comparisons" name="Comparisons / Transitions" fill="#2ef0a0" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* KMP Failure Table + Levenshtein OCR Fuzzy Checker */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-border bg-muted/30 p-3">
                <p className="text-xs font-semibold text-primary">KMP Prefix Function π (&quot;{matcher.kmpSample.pattern}&quot;)</p>
                <div className="mt-2 flex flex-wrap gap-1 font-mono text-[11px]">
                  {matcher.kmpSample.pattern.split("").map((ch, idx) => (
                    <div key={idx} className="grid rounded border border-border bg-card px-1.5 py-1 text-center">
                      <span className="text-foreground">{ch}</span>
                      <span className="text-[10px] text-primary">{matcher.kmpSample.pi[idx]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/30 p-3">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-warning">
                  <Search className="size-3.5" /> OCR Fuzzy Match (Levenshtein DP)
                </p>
                <div className="mt-2 flex items-center gap-1.5">
                  <Input value={ocrToken} onChange={(e) => setOcrToken(e.target.value)} className="h-7 font-mono text-xs" />
                  <span className="text-xs text-muted-foreground">vs</span>
                  <Input value={targetHazard} onChange={(e) => setTargetHazard(e.target.value)} className="h-7 font-mono text-xs" />
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  Edit Distance: <strong className="font-mono text-foreground">{editDp.distance}</strong>{" "}
                  {editDp.distance <= 2 ? (
                    <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 className="size-3" /> Caught OCR typo</span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-critical"><ShieldAlert className="size-3" /> Distinct token</span>
                  )}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

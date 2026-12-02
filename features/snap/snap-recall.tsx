"use client";

import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { toast } from "sonner";
import { Camera, Check, Copy, FileImage, Loader2, ScanLine, Sparkles } from "lucide-react";
import { ConfirmAction } from "@/components/forms/confirm-action";
import { ButtonLink } from "@/components/ui/button-link";
import { Button } from "@/components/ui/button";
import { recordQualityTest } from "@/features/operations/actions";
import { analyseFinding, scanReport, type Analysis } from "@/features/snap/actions";
import { Finding, TEST_TYPES } from "@/features/snap/schema";
import { cn } from "@/lib/utils";

const EMPTY: Finding = Finding.parse({});
type Ok = Extract<Analysis, { ok: true }>;

export function SnapRecall({ aiReady, canRecord, inspector }: { aiReady: boolean; canRecord: boolean; inspector: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [finding, setFinding] = useState<Finding>(EMPTY);
  const [read, setRead] = useState<"idle" | "ai" | "manual">("idle");
  const [result, setResult] = useState<Ok | null>(null);
  const [scanning, startScan] = useTransition();
  const [analysing, startAnalyse] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  function choose(f: File | null) {
    if (!f) return;
    if (preview) URL.revokeObjectURL(preview);
    setFile(f); setPreview(f.type.startsWith("image/") ? URL.createObjectURL(f) : null);
    setResult(null); setRead("idle");
  }
  async function useSample() {
    const blob = await fetch("/samples/lab-report-turmeric.png").then((r) => r.blob());
    choose(new File([blob], "lab-report-turmeric.png", { type: "image/png" }));
  }
  function scan() {
    if (!file) return;
    startScan(async () => {
      const fd = new FormData(); fd.set("file", file);
      const r = await scanReport(fd);
      if (!r.ok) { toast.error(r.message); setRead("manual"); return; }
      setFinding(r.finding); setRead("ai");
    });
  }
  function analyse() {
    startAnalyse(async () => {
      const r = await analyseFinding(finding);
      if (!r.ok) { toast.error(r.message); return; }
      setResult(r);
      requestAnimationFrame(() => document.getElementById("snap-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    });
  }
  const set = <K extends keyof Finding>(k: K, v: Finding[K]) => setFinding((f) => ({ ...f, [k]: v }));
  const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

  return (
    <div className="grid gap-10">
      <Steps step={result ? 3 : read !== "idle" ? 2 : 1} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1 — the photo */}
        <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files[0] ?? null); }}
             className="relative grid min-h-80 place-items-center overflow-hidden rounded-3xl border border-dashed border-border bg-card/60 p-6">
          {preview ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL preview */}
              <img src={preview} alt="Uploaded lab report" className="max-h-96 w-full rounded-xl object-contain" />
              {scanning && <motion.div className="pointer-events-none absolute inset-x-6 h-1 rounded-full bg-primary shadow-[0_0_24px_4px_var(--glow)]"
                                       initial={{ top: "10%" }} animate={{ top: ["10%", "88%", "10%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }} />}
            </>
          ) : file ? (
            <p className="flex items-center gap-2 text-muted-foreground"><FileImage className="size-5" /> {file.name}</p>
          ) : (
            <div className="grid justify-items-center gap-3 text-center">
              <Camera className="size-10 text-primary" />
              <p className="max-w-xs text-muted-foreground">Drop a photo or PDF of a lab report here, or take a picture with your phone.</p>
            </div>
          )}
          <input ref={input} type="file" accept="image/*,application/pdf" capture="environment" className="hidden"
                 onChange={(e) => choose(e.target.files?.[0] ?? null)} />
          <div className="absolute bottom-4 flex flex-wrap justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => input.current?.click()}>{file ? "Change file" : "Choose file"}</Button>
            <Button variant="outline" size="sm" onClick={useSample}>Use sample report</Button>
          </div>
        </div>

        {/* 2 — what was read */}
        <div className="grid content-start gap-4 rounded-3xl border border-border bg-card/60 p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={scan} disabled={!file || scanning || !aiReady}>
              {scanning ? <Loader2 className="size-4 animate-spin" /> : <ScanLine className="size-4" />} Read with AI
            </Button>
            {!aiReady && <span className="text-xs text-muted-foreground">AI vision needs GEMINI_API_KEY — type the values instead.</span>}
            {read === "ai" && <span className="inline-flex items-center gap-1 text-xs text-primary"><Sparkles className="size-3.5" /> Read by AI — check before continuing</span>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Lot number" value={finding.lot_code} onChange={(v) => set("lot_code", v)} placeholder="IL-2026-0144" mono />
            <Field label="Product / ingredient" value={finding.product_or_ingredient} onChange={(v) => set("product_or_ingredient", v)} />
            <Field label="Parameter tested" value={finding.parameter} onChange={(v) => set("parameter", v)} placeholder="Lead (Pb)" />
            <label className="grid gap-1 text-sm"><span className="text-muted-foreground">Test type</span>
              <select value={finding.test_type} onChange={(e) => set("test_type", e.target.value as Finding["test_type"])}
                      className="h-9 rounded-lg border border-input bg-transparent px-2">{TEST_TYPES.map((t) => <option key={t}>{t}</option>)}</select>
            </label>
            <Field label="Measured value" value={finding.measured_value?.toString() ?? ""} onChange={(v) => set("measured_value", num(v))} inputMode="decimal" />
            <Field label="Unit" value={finding.unit} onChange={(v) => set("unit", v)} placeholder="mg/kg" />
            <Field label="Maximum limit" value={finding.upper_limit?.toString() ?? ""} onChange={(v) => set("upper_limit", num(v))} inputMode="decimal" />
            <Field label="Minimum limit" value={finding.lower_limit?.toString() ?? ""} onChange={(v) => set("lower_limit", num(v))} inputMode="decimal" />
            <Field label="Laboratory" value={finding.lab_name} onChange={(v) => set("lab_name", v)} />
            <Field label="Test date" value={finding.tested_on} onChange={(v) => set("tested_on", v)} placeholder="YYYY-MM-DD" />
          </div>
          <Button onClick={analyse} disabled={analysing || !finding.lot_code.trim()} className="justify-self-start">
            {analysing ? <Loader2 className="size-4 animate-spin" /> : null} Find the lot and its impact
          </Button>
        </div>
      </div>

      {result && <Result r={result} canRecord={canRecord} inspector={inspector} />}
    </div>
  );
}

function Steps({ step }: { step: number }) {
  const labels = ["Snap the report", "Check what was read", "See who is affected"];
  return (
    <ol className="flex flex-wrap gap-2">
      {labels.map((l, i) => (
        <li key={l} className={cn("rounded-full border px-4 py-1.5 text-sm transition",
                                  i + 1 <= step ? "border-primary text-primary shadow-[0_0_18px_-6px_var(--glow)]" : "border-border text-muted-foreground")}>
          {i + 1}. {l}
        </li>
      ))}
    </ol>
  );
}

function Field({ label, value, onChange, placeholder, mono, inputMode }:
  { label: string; value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean; inputMode?: "decimal" }) {
  return (
    <label className="grid gap-1 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} inputMode={inputMode}
             className={cn("h-9 rounded-lg border border-input bg-transparent px-3 outline-none focus:border-primary", mono && "font-mono")} />
    </label>
  );
}

function Result({ r, canRecord, inspector }: { r: Ok; canRecord: boolean; inspector: string }) {
  const [lang, setLang] = useState<"en" | "hi">("en");
  const [copied, setCopied] = useState(false);
  const t = r.impact?.totals;
  const tone = r.verdict === "fail" ? "critical" : r.verdict === "pass" ? "success" : "warning";
  return (
    <motion.section id="snap-result" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="grid scroll-mt-24 gap-6">
      <div className={cn("rounded-3xl border p-6 sm:p-8",
                         tone === "critical" ? "border-critical/50 bg-critical/10 shadow-[0_0_60px_-20px_var(--color-critical)]"
                         : tone === "success" ? "border-success/40 bg-success/10" : "border-warning/50 bg-warning/10")}>
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Verdict</p>
        <p className="mt-1 font-display text-4xl uppercase sm:text-5xl">
          {r.verdict === "fail" ? "Not safe — recall advised" : r.verdict === "pass" ? "Within limits" : "Needs a person to decide"}
        </p>
        <p className="mt-2 text-muted-foreground">{r.finding.parameter}: {r.verdictReason}.</p>
      </div>

      {!r.subject ? (
        <p className="rounded-2xl border border-border p-5 text-muted-foreground">
          No ingredient lot (IL-…) or finished lot (FL-…) with the code <span className="font-mono">{r.finding.lot_code}</span> is visible to your role.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-4">
          <Stat label={r.subject.type === "ingredient_lot" ? "Ingredient lot" : "Finished lot"} value={r.subject.code}
                sub={`${r.subject.name}${r.subject.supplier ? ` · ${r.subject.supplier}` : ""} · ${r.subject.status}`}
                href={r.subject.type === "ingredient_lot" ? `/app/ingredient-lots/${r.subject.id}` : `/app/finished-lots/${r.subject.id}`} />
          {r.risk && <Stat label="Model predicted" value={r.risk.p_fail < 0.01 ? "Under 1% risk" : `${Math.round(r.risk.p_fail * 100)}% risk`} sub={`${r.risk.band} risk band before this test`} />}
          {t && <Stat label="Reached" value={`${t.retailers} retailers`} sub={`${t.shipments} shipments · ${t.finished_lots} finished lots`} />}
          {t && <Stat label="Units affected" value={Number(t.units_affected).toLocaleString("en-IN")} sub={`${Number(t.units_in_warehouses).toLocaleString("en-IN")} still in warehouses`} />}
        </div>
      )}

      {r.impact && r.impact.retailers.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {r.impact.retailers.map((x) => <span key={x.name} className="rounded-full border border-border px-3 py-1 text-sm">{x.name} · {x.city}</span>)}
        </div>
      )}

      <div className="rounded-3xl border border-border bg-card/60 p-6">
        <div className="flex flex-wrap items-center gap-2">
          <p className="mr-auto font-display text-2xl uppercase">Recall notice</p>
          <span className="text-xs text-muted-foreground">{r.notice.drafted_by === "ai" ? "Drafted by AI from the database facts" : "Template filled from the database facts"}</span>
          <div className="inline-flex rounded-full border border-border p-1 text-sm">
            {(["en", "hi"] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLang(l)}
                      className={cn("rounded-full px-3 py-1", lang === l ? "bg-primary text-primary-foreground" : "text-muted-foreground")}>{l === "en" ? "English" : "हिन्दी"}</button>
            ))}
          </div>
          <Button variant="outline" size="sm" onClick={async () => { await navigator.clipboard.writeText(r.notice[lang]); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} Copy
          </Button>
        </div>
        <p className="mt-4 whitespace-pre-line leading-relaxed">{r.notice[lang]}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {r.subject?.type === "ingredient_lot" && <ButtonLink href={`/app/recalls/simulate?lot=${r.subject.id}`}>Open the full recall simulation</ButtonLink>}
        {r.subject && canRecord && (
          <ConfirmAction trigger="Save as a quality test" title="Save this lab result?" confirmLabel="Save result"
            description={<>This adds a quality test for <b>{r.subject.code}</b>. {r.verdict === "fail" ? "Because it fails, the database will put the lot on hold automatically." : ""}</>}
            action={() => recordQualityTest({
              subject_type: r.subject!.type, subject_id: r.subject!.id, test_type: r.finding.test_type, parameter: r.finding.parameter || "Lab finding",
              measured_value: r.finding.measured_value ?? undefined, unit: r.finding.unit || undefined,
              lower_limit: r.finding.lower_limit ?? undefined, upper_limit: r.finding.upper_limit ?? undefined,
              manual_result: r.finding.measured_value == null ? (r.verdict === "unknown" ? "pending" : r.verdict) : "",
              lab_name: r.finding.lab_name || "External laboratory", inspector_name: inspector,
              tested_at: /^\d{4}-\d{2}-\d{2}/.test(r.finding.tested_on) ? r.finding.tested_on.slice(0, 10) : new Date().toISOString().slice(0, 10),
              notes: "Recorded from a scanned lab report (Snap-to-Recall).",
            })} />
        )}
      </div>
    </motion.section>
  );
}

function Stat({ label, value, sub, href }: { label: string; value: string; sub: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-3xl uppercase">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{sub}</p>
    </>
  );
  const cls = "rounded-2xl border border-border bg-card/60 p-5";
  return href ? <Link href={href} className={cn(cls, "transition hover:border-primary")}>{body}</Link> : <div className={cls}>{body}</div>;
}

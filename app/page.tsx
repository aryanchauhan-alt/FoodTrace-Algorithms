import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Plus } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AnimatedNumber } from "@/components/data/animated-number";
import { Reveal } from "@/components/motion/reveal";
import { getPublicStats } from "@/features/public/stats";
import { ScrollWords } from "@/features/public/scroll-words";
import { SiteMenu } from "@/features/public/site-menu";
import { getSamplePassports } from "@/features/passport/data";
import { VerifyBox } from "@/features/passport/verify-box";
import { HeroWorld } from "@/features/world/hero-world";
import { getPublicNetwork } from "@/services/world";

const TICKER = ["Trace every lot", "Recall in minutes", "Ask in Hindi or English", "Snap a lab report", "Predict the next failure", "Scan any pack"];

const FEATURES = [
  { tag: "AI · Voice · हिन्दी", title: "Just ask", body: "Type or say a question — “where did the turmeric lot go?” — in English or Hindi. The copilot looks it up in the live records and shows you its sources.", visual: "chat" },
  { tag: "AI vision", title: "Snap-to-Recall", body: "Photograph a lab report. FoodTrace reads the lot number and the result, finds every shop it reached, and drafts the recall notice in two languages.", visual: "snap" },
  { tag: "Machine learning", title: "Risk radar", body: "Learns from every past lab test to flag which incoming lots are most likely to fail — so the lab tests the risky ones first.", visual: "radar" },
  { tag: "3D · Live", title: "The whole chain, in 3D", body: "Farms, factories, warehouses and shops as a miniature world. Pick a bad lot and watch exactly where it spread.", visual: "world" },
] as const;

const STEPS = [
  { t: "Harvest", d: "Each lot is logged with its farm, supplier and harvest date." },
  { t: "Make", d: "Batches record exactly which lots went in. Unsafe inputs are refused." },
  { t: "Ship", d: "Stock leaves oldest-first; cold trucks report their temperature." },
  { t: "Protect", d: "One failed test shows every affected pack, truck and shop." },
];

const FAQ = [
  { q: "Is the data real?", a: "Everything on this site comes from one live database: 35 places, hundreds of lots and shipments for a fictional region. Nothing is hard-coded." },
  { q: "Can the AI make things up?", a: "It can only call a fixed list of read-only lookups and must answer from what they return. Every answer lists the records it used, and it only sees what your role is allowed to see." },
  { q: "Does it work without the internet AI?", a: "Yes. Without an AI key the copilot falls back to a keyword mode, and Snap-to-Recall lets you type the report values by hand. The tracing and recall maths always run in the database." },
  { q: "Who is it for?", a: "Quality teams, factory managers, warehouses, suppliers and shops — each signs in and sees only their own part of the chain. Shoppers can check any pack without signing in." },
];

export default async function Home() {
  const [stats, network, samples] = await Promise.all([getPublicStats(), getPublicNetwork(), getSamplePassports()]);
  const sampleButtons = [
    samples.safe && { label: `✓ ${samples.safe.product}`, token: samples.safe.token },
    samples.recalled && { label: `⚠ ${samples.recalled.product} (recalled lot)`, token: samples.recalled.token },
  ].filter(Boolean) as { label: string; token: string }[];

  return (
    <div className="overflow-x-clip">
      {/* ---------------------------------------------------------------- top bar */}
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <SiteMenu />
      </header>

      {/* ---------------------------------------------------------------- hero */}
      <section className="relative px-5 pt-28 sm:px-8 sm:pt-32">
        <h1 className="display relative mx-auto max-w-6xl text-center text-[19vw] text-primary glow-text sm:text-[15vw] lg:text-[11.5rem]">
          Farm to fork.<br /><span className="text-foreground [text-shadow:none]">No guesswork.</span>
          <Pill className="top-[8%] left-[6%] -rotate-6">Live database</Pill>
          <Pill className="top-[38%] right-[4%] rotate-[5deg]">AI copilot</Pill>
          <Pill className="bottom-[6%] left-[22%] rotate-[3deg]">हिन्दी + English</Pill>
        </h1>
        <Reveal delay={0.2} className="mx-auto mt-6 max-w-xl text-center text-lg text-muted-foreground">
          FoodTrace follows every ingredient from the field to the shop shelf — and when something goes wrong, it tells you exactly where it went.
        </Reveal>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/login" className="inline-flex items-center gap-3 rounded-full bg-primary py-2 pr-2 pl-6 text-lg font-semibold text-primary-foreground shadow-[0_0_50px_-10px_var(--glow)] transition hover:scale-[1.02]">
            Open FoodTrace <span className="grid size-10 place-items-center rounded-full bg-primary-foreground text-primary"><ArrowUpRight className="size-5" /></span>
          </Link>
          <a href="#verify" className="inline-flex items-center rounded-full border border-border px-6 text-lg font-semibold transition hover:border-primary">Check a pack</a>
        </div>

        <Reveal delay={0.3} className="relative mx-auto mt-14 h-[440px] max-w-6xl overflow-hidden rounded-[2rem] border border-primary/20 shadow-[0_0_120px_-40px_var(--glow)] sm:h-[560px]">
          {network && <HeroWorld network={network} />}
          <span className="pointer-events-none absolute top-4 left-4 rounded-full bg-background/80 px-3 py-1 text-xs text-muted-foreground backdrop-blur">
            Live · {network?.nodes.length ?? 0} places · {network?.flows.length ?? 0} routes
          </span>
        </Reveal>
      </section>

      {/* ---------------------------------------------------------------- ticker */}
      <div className="relative my-20 -rotate-2 bg-primary py-4 text-primary-foreground shadow-[0_0_80px_-20px_var(--glow)]">
        <div className="marquee flex w-max gap-10 whitespace-nowrap">
          {[...TICKER, ...TICKER].map((t, i) => <span key={i} className="display text-4xl sm:text-5xl">{t} <span className="opacity-50">●</span></span>)}
        </div>
      </div>

      {/* ---------------------------------------------------------------- about */}
      <section className="mx-auto max-w-5xl px-5 py-16 text-center sm:px-8">
        <p className="eyebrow">In one breath</p>
        <ScrollWords className="mt-8 text-3xl font-bold leading-tight tracking-tight sm:text-5xl"
          text="When a lab finds lead in turmeric, most companies spend *a *week digging through spreadsheets. FoodTrace answers in *seconds: which batches, which trucks, which shops — and drafts the notice for you." />
      </section>

      {/* ---------------------------------------------------------------- numbers */}
      {stats && (
        <section className="mx-auto grid max-w-6xl grid-cols-2 gap-px px-5 sm:px-8 md:grid-cols-4">
          {[["Farms", stats.farms], ["Ingredient lots", stats.ingredient_lots], ["Finished lots", stats.finished_lots], ["Units traced", stats.units_traced]].map(([l, v]) => (
            <div key={l as string} className="py-6 text-center">
              <p className="display text-5xl text-primary glow-text sm:text-6xl"><AnimatedNumber value={v as number} /></p>
              <p className="eyebrow mt-2">{l}</p>
            </div>
          ))}
        </section>
      )}

      {/* ---------------------------------------------------------------- features */}
      <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-24 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="eyebrow">What it does</p>
          <h2 className="display text-6xl sm:text-8xl">The good stuff</h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-2">
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={i * 0.05}>
              <Link href="/login" className="group block">
                <div className="relative aspect-[4/3] overflow-hidden rounded-[1.75rem] border border-border bg-card transition duration-500 group-hover:border-primary/50 group-hover:shadow-[0_0_80px_-30px_var(--glow)]">
                  <Visual kind={f.visual} />
                </div>
                <div className="mt-4 flex items-start gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="display text-4xl">{f.title}</p>
                    <p className="mt-1 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{f.tag}</p>
                    <p className="mt-3 max-w-md text-muted-foreground">{f.body}</p>
                  </div>
                  <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition group-hover:rotate-45"><ArrowUpRight className="size-5" /></span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- how it works */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <p className="eyebrow">How it works</p>
          <h2 className="display text-6xl sm:text-8xl">One unbroken chain</h2>
        </div>
        <div className="relative mt-14">
          <svg viewBox="0 0 1000 120" className="absolute inset-x-0 top-6 hidden h-24 w-full md:block" aria-hidden="true" preserveAspectRatio="none">
            <path d="M0 60 C 120 0, 200 120, 330 60 S 540 0, 660 60 S 880 120, 1000 50" fill="none" stroke="var(--glow)" strokeWidth="3" strokeLinecap="round" className="drop-shadow-[0_0_8px_var(--glow)]" />
          </svg>
          <ol className="relative grid gap-10 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.t} className={i % 2 ? "md:pt-28" : ""}>
                <span className="grid size-12 place-items-center rounded-full border-2 border-primary bg-background font-mono text-primary shadow-[0_0_30px_-6px_var(--glow)]">{String(i + 1).padStart(2, "0")}</span>
                <p className="display mt-4 text-4xl">{s.t}</p>
                <p className="mt-2 text-muted-foreground">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- verify */}
      <section id="verify" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-20 sm:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-primary p-8 text-primary-foreground sm:p-14">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.22em] opacity-70">For shoppers</p>
              <h2 className="display mt-4 text-6xl sm:text-7xl">Is this pack safe?</h2>
              <p className="mt-4 max-w-md text-lg opacity-80">Every pack has a QR code. Scan it — or paste the code — to see where it came from, its checks, and whether it has been recalled. No sign-in.</p>
            </div>
            <VerifyBox samples={sampleButtons} />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- FAQ */}
      <section id="faq" className="mx-auto max-w-4xl scroll-mt-20 px-5 py-20 sm:px-8">
        <h2 className="display text-6xl sm:text-8xl">Fair questions</h2>
        <div className="mt-10 grid gap-3">
          {FAQ.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-border bg-card/60 px-6 py-5 open:border-primary/40">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-xl font-semibold">
                {f.q} <Plus className="size-5 shrink-0 text-primary transition group-open:rotate-45" />
              </summary>
              <p className="mt-3 text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- closing */}
      <section className="px-5 pt-16 pb-10 text-center sm:px-8">
        <p className="eyebrow">Ready when you are</p>
        <Link href="/login" className="group mt-6 inline-block">
          <span className="display block text-[18vw] text-primary glow-text transition group-hover:scale-[1.02] sm:text-[13vw] lg:text-[11rem]">Let&apos;s trace</span>
        </Link>
      </section>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Logo />
          <p>FoodTrace · RV College of Engineering · 2026</p>
        </div>
      </footer>
    </div>
  );
}

function Pill({ children, className }: { children: React.ReactNode; className: string }) {
  return (
    <span className={`absolute hidden rounded-full bg-foreground px-4 py-2 font-sans text-sm font-semibold normal-case tracking-normal text-background [text-shadow:none] sm:inline-block ${className}`}>
      {children}
    </span>
  );
}

function Visual({ kind }: { kind: (typeof FEATURES)[number]["visual"] }) {
  if (kind === "chat") return (
    <div className="absolute inset-0 grid content-center gap-3 bg-[radial-gradient(circle_at_70%_20%,color-mix(in_oklab,var(--glow-2)_22%,transparent),transparent_60%)] p-8">
      <p className="justify-self-end rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">लॉट IL-2026-0144 कहाँ-कहाँ गया?</p>
      <p className="max-w-[85%] rounded-2xl rounded-bl-md border border-border bg-background/80 px-4 py-2.5">8 बैच, 12 तैयार लॉट, 22 शिपमेंट — 10 रिटेलर तक।</p>
      <p className="flex gap-2 text-xs text-muted-foreground"><span className="rounded bg-muted px-1.5 py-0.5 font-mono">recall_impact</span><span className="rounded bg-muted px-1.5 py-0.5 font-mono">search_records</span></p>
    </div>
  );
  if (kind === "snap") return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle_at_30%_80%,color-mix(in_oklab,var(--glow-3)_22%,transparent),transparent_60%)] p-8">
      <div className="relative w-[85%] rotate-[-3deg] overflow-hidden rounded-xl shadow-2xl transition duration-500 group-hover:rotate-0">
        <Image src="/samples/lab-report-turmeric.png" alt="A sample lab report" width={1350} height={930} className="w-full" />
        <span className="absolute inset-x-0 top-1/2 h-1 bg-primary shadow-[0_0_24px_6px_var(--glow)]" />
      </div>
    </div>
  );
  if (kind === "radar") return (
    <div className="absolute inset-0 grid place-items-center bg-[radial-gradient(circle,color-mix(in_oklab,var(--glow)_12%,transparent),transparent_65%)]">
      <div className="relative size-64">
        {[1, 0.72, 0.44].map((s) => <span key={s} className="absolute inset-0 m-auto rounded-full border border-primary/30" style={{ width: `${s * 100}%`, height: `${s * 100}%` }} />)}
        <span className="absolute inset-0 animate-[spin_5s_linear_infinite] rounded-full bg-[conic-gradient(from_0deg,color-mix(in_oklab,var(--glow)_45%,transparent),transparent_25%)]" />
        {[[18, 30, true], [70, 22, false], [62, 70, true], [30, 75, false], [48, 45, false]].map(([x, y, hot], i) => (
          <span key={i} className={`absolute size-3 rounded-full ${hot ? "bg-critical shadow-[0_0_16px_4px_var(--color-critical)]" : "bg-primary/70"}`} style={{ left: `${x}%`, top: `${y}%` }} />
        ))}
      </div>
    </div>
  );
  return (
    <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_60%,color-mix(in_oklab,var(--glow-2)_20%,transparent),transparent_60%)]">
      <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
        {[[60, 80, 170, 140], [60, 220, 170, 140], [170, 140, 270, 90], [170, 140, 270, 200], [270, 90, 350, 60], [270, 90, 350, 130], [270, 200, 350, 180], [270, 200, 350, 250]].map(([a, b, c, d], i) => (
          <line key={i} x1={a} y1={b} x2={c} y2={d} stroke={i < 4 ? "var(--critical)" : "var(--glow)"} strokeWidth="2" strokeDasharray="5 6" opacity="0.8" />
        ))}
        {[[60, 80], [60, 220], [170, 140], [270, 90], [270, 200], [350, 60], [350, 130], [350, 180], [350, 250]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={i === 0 ? 11 : 8} fill={i === 0 ? "var(--critical)" : "var(--glow)"} style={{ filter: "drop-shadow(0 0 8px currentColor)" }} />
        ))}
      </svg>
    </div>
  );
}

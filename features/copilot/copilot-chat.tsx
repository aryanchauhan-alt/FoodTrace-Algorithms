"use client";

import { useRef, useState, useSyncExternalStore, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUp, Database, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { askCopilot, type ChatTurn, type CopilotReply, type Lang } from "@/features/copilot/actions";
import { cn } from "@/lib/utils";

type Msg = ChatTurn & { reply?: CopilotReply };

const SUGGEST: Record<Lang, string[]> = {
  en: ["Where did lot IL-2026-0144 go?", "Which incoming lots are most likely to fail?", "Which supplier performs worst?",
       "What stock expires in the next 30 days?", "Any cold-chain temperature breaches?", "Show the latest failed lab tests"],
  hi: ["लॉट IL-2026-0144 कहाँ-कहाँ गया?", "कौन से लॉट के फेल होने का जोखिम सबसे ज़्यादा है?", "सबसे खराब सप्लायर कौन है?",
       "अगले 30 दिनों में कौन सा स्टॉक एक्सपायर होगा?", "किन शिपमेंट में तापमान सीमा टूटी?", "हाल के फेल टेस्ट दिखाओ"],
};

/* ---- Web Speech API (Chrome/Edge/Safari). Not in TS's DOM lib, so typed minimally here. ---- */
type SR = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
const speechCtor = () => (typeof window === "undefined" ? undefined
  : ((window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition
     ?? (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition));
const noop = () => () => {};
const useSpeechSupported = () => useSyncExternalStore(noop, () => Boolean(speechCtor()), () => false);

export function CopilotChat({ aiReady }: { aiReady: boolean }) {
  const [lang, setLang] = useState<Lang>("en");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [listening, setListening] = useState(false);
  const [speak, setSpeak] = useState(false);
  const [pending, start] = useTransition();
  const rec = useRef<SR | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const voice = useSpeechSupported();

  function say(text: string) {
    if (!speak || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`]/g, ""));
    u.lang = lang === "hi" ? "hi-IN" : "en-IN";
    speechSynthesis.speak(u);
  }

  function send(text: string) {
    const q = text.trim();
    if (!q || pending) return;
    const history: Msg[] = [...msgs, { role: "user", text: q }];
    setMsgs(history);
    setDraft("");
    start(async () => {
      const reply = await askCopilot({ lang, history: history.slice(-10).map(({ role, text }) => ({ role, text })) });
      setMsgs((m) => [...m, { role: "assistant", text: reply.text, reply }]);
      say(reply.text);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }));
    });
  }

  function toggleMic() {
    if (listening) { rec.current?.stop(); return; }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.interimResults = true;
    r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript; else interim += res[0].transcript;
      }
      setDraft(finalText + interim);
    };
    r.onerror = () => setListening(false);
    r.onend = () => { setListening(false); if (finalText.trim()) send(finalText); };
    rec.current = r;
    setListening(true);
    r.start();
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-full border border-border bg-card p-1 text-sm">
          {(["en", "hi"] as const).map((l) => (
            <button key={l} type="button" onClick={() => setLang(l)}
                    className={cn("rounded-full px-4 py-1.5 transition", lang === l ? "bg-primary text-primary-foreground shadow-[0_0_20px_-4px_var(--glow)]" : "text-muted-foreground hover:text-foreground")}>
              {l === "en" ? "English" : "हिन्दी"}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => { setSpeak((s) => !s); if (speak && typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }}
                className="inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-2 text-sm text-muted-foreground transition hover:text-foreground">
          {speak ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />} {speak ? "Reading answers aloud" : "Read answers aloud"}
        </button>
        <span className={cn("ml-auto rounded-full px-3 py-1 text-xs font-medium",
                            aiReady ? "bg-primary/15 text-primary" : "bg-warning/15 text-warning-foreground")}>
          {aiReady ? "Gemini AI · tool calling" : "Keyword mode · add GEMINI_API_KEY for full AI"}
        </span>
      </div>

      <div className="min-h-[22rem] rounded-3xl border border-border bg-card/60 p-4 sm:p-6">
        {msgs.length === 0 ? (
          <div className="grid gap-5">
            <p className="max-w-xl text-muted-foreground">
              {lang === "hi" ? "अपने सप्लाई चेन डेटा के बारे में हिंदी या अंग्रेज़ी में पूछें — बोलकर भी। हर उत्तर डेटाबेस के रिकॉर्ड से आता है।"
                             : "Ask about your supply chain in plain English or Hindi — or just say it. Every answer comes from live database records, which are shown underneath."}
            </p>
            <div className="flex flex-wrap gap-2">
              {SUGGEST[lang].map((s) => (
                <button key={s} type="button" onClick={() => send(s)}
                        className="rounded-full border border-border px-4 py-2 text-left text-sm transition hover:border-primary hover:text-primary">{s}</button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid gap-5">
            <AnimatePresence initial={false}>
              {msgs.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}
                            className={cn("max-w-3xl", m.role === "user" && "justify-self-end")}>
                  {m.role === "user" ? (
                    <p className="rounded-2xl rounded-br-md bg-primary px-4 py-2.5 text-primary-foreground">{m.text}</p>
                  ) : (
                    <Answer reply={m.reply!} />
                  )}
                </motion.div>
              ))}
            </AnimatePresence>
            {pending && <p className="animate-pulse text-sm text-muted-foreground">{lang === "hi" ? "डेटाबेस देख रहा हूँ…" : "Checking the database…"}</p>}
            <div ref={endRef} />
          </div>
        )}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); send(draft); }}
            className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 pl-5 focus-within:border-primary focus-within:shadow-[0_0_30px_-8px_var(--glow)]">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} disabled={pending}
               placeholder={listening ? (lang === "hi" ? "सुन रहा हूँ…" : "Listening…") : lang === "hi" ? "अपना प्रश्न लिखें…" : "Ask a question…"}
               className="min-w-0 flex-1 bg-transparent py-2 outline-none placeholder:text-muted-foreground" aria-label="Question" />
        {voice && (
          <button type="button" onClick={toggleMic} aria-label={listening ? "Stop listening" : "Speak your question"}
                  className={cn("grid size-10 place-items-center rounded-full transition",
                                listening ? "animate-pulse bg-critical text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
            {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
          </button>
        )}
        <button type="submit" disabled={pending || !draft.trim()} aria-label="Send"
                className="grid size-10 place-items-center rounded-full bg-primary text-primary-foreground transition disabled:opacity-40">
          <ArrowUp className="size-4" />
        </button>
      </form>
    </div>
  );
}

function Answer({ reply }: { reply: CopilotReply }) {
  return (
    <div className="grid gap-3">
      <p className="whitespace-pre-line leading-relaxed">
        {reply.text.split(/(\*\*[^*]+\*\*)/g).map((s, i) =>
          s.startsWith("**") && s.endsWith("**") ? <strong key={i} className="text-primary">{s.slice(2, -2)}</strong> : s)}
      </p>
      {reply.records.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {reply.records.map((r) => {
            const inner = (
              <>
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{r.kind}</span>
                <span className="font-mono text-sm">{r.code}</span>
                <span className="truncate text-sm text-muted-foreground">{r.label}{r.detail ? ` · ${r.detail}` : ""}</span>
              </>
            );
            const cls = "grid gap-0.5 rounded-xl border border-border bg-background/60 px-3 py-2 transition";
            return r.href
              ? <Link key={`${r.kind}${r.code}`} href={r.href} className={cn(cls, "hover:border-primary")}>{inner}</Link>
              : <div key={`${r.kind}${r.code}`} className={cls}>{inner}</div>;
          })}
        </div>
      )}
      {reply.tools.length > 0 && (
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Database className="size-3.5" /> {reply.mode === "ai" ? "AI used" : "Looked up"}:
          {[...new Set(reply.tools)].map((t) => <code key={t} className="rounded bg-muted px-1.5 py-0.5">{t}</code>)}
        </p>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, X } from "lucide-react";

const LINKS = [
  { href: "#features", label: "What it does" },
  { href: "#verify", label: "Check a pack" },
  { href: "#faq", label: "Questions" },
];

/** Square menu button that drops a stack of pill links — the only navigation on the public site. */
export function SiteMenu() {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={open ? "Close menu" : "Open menu"}
              className="relative z-50 grid size-11 place-items-center rounded-lg border-2 border-primary text-primary transition hover:shadow-[0_0_24px_-4px_var(--glow)]">
        {open ? <X className="size-5" /> : <span className="grid gap-1"><span className="block h-0.5 w-5 bg-current" /><span className="block h-0.5 w-3.5 bg-current" /></span>}
      </button>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-background/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.ul className="absolute right-0 z-50 mt-3 grid justify-items-end gap-2"
                       initial="hidden" animate="show" exit="hidden" variants={{ show: { transition: { staggerChildren: 0.05 } } }}>
              {LINKS.map((l) => (
                <motion.li key={l.href} variants={{ hidden: { opacity: 0, y: -10, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1 } }}>
                  <a href={l.href} onClick={() => setOpen(false)}
                     className="block whitespace-nowrap rounded-full bg-foreground px-7 py-3.5 text-xl font-semibold text-background transition hover:bg-primary">{l.label}</a>
                </motion.li>
              ))}
              <motion.li variants={{ hidden: { opacity: 0, y: -10, scale: 0.95 }, show: { opacity: 1, y: 0, scale: 1 } }}>
                <Link href="/login" className="flex items-center gap-4 whitespace-nowrap rounded-full border border-primary/40 bg-background py-2 pr-2 pl-7 text-xl font-semibold shadow-[0_0_40px_-10px_var(--glow)]">
                  Sign in <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><ArrowUpRight className="size-5" /></span>
                </Link>
              </motion.li>
            </motion.ul>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

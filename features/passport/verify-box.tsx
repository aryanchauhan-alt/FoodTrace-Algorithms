"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Accepts a scanned QR URL or the bare code and opens the public passport. */
export function VerifyBox({ samples }: { samples?: { label: string; token: string }[] }) {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const go = (raw: string) => {
    const m = raw.trim().match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    if (!m) { setError("That doesn't look like a FoodTrace code."); return; }
    router.push(`/verify/${m[0].toLowerCase()}`);
  };
  return (
    <div className="rounded-2xl border border-border bg-card p-5 text-foreground">
      <form onSubmit={(e) => { e.preventDefault(); go(value); }} className="flex flex-col gap-2 sm:flex-row">
        <label className="sr-only" htmlFor="verify-code">Product code</label>
        <Input id="verify-code" value={value} onChange={(e) => { setValue(e.target.value); setError(null); }}
               placeholder="Paste the code or link from the pack" className="h-11 bg-background" />
        <Button type="submit" size="lg" className="h-11"><ScanLine data-icon="inline-start" />Verify</Button>
      </form>
      {error && <p className="mt-2 text-xs text-destructive" role="alert">{error}</p>}
      {samples && samples.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          Try a real pack:
          {samples.map((s) => (
            <button key={s.token} type="button" onClick={() => go(s.token)} className="rounded-full border border-border bg-background px-3 py-1 font-medium text-foreground hover:border-primary">{s.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

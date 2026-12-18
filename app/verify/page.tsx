import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { VerifyBox } from "@/features/passport/verify-box";
import { getSamplePassports } from "@/features/passport/data";

export const metadata: Metadata = { title: "Verify a product" };

export default async function Page() {
  const s = await getSamplePassports();
  const samples = [s.safe && { label: `✓ ${s.safe.product}`, token: s.safe.token }, s.recalled && { label: `⚠ ${s.recalled.product}`, token: s.recalled.token }]
    .filter(Boolean) as { label: string; token: string }[];
  return (
    <main className="grid min-h-svh place-items-center bg-forest px-5 text-ivory">
      <div className="w-full max-w-lg">
        <Logo className="text-sage [&_span]:text-ivory" />
        <h1 className="mt-8 font-heading text-4xl tracking-tight">Verify a product</h1>
        <p className="mt-3 text-sm text-sage">Scan with your camera, upload a QR code image, or paste the pack code here.</p>
        <div className="mt-6"><VerifyBox samples={samples} /></div>
      </div>
    </main>
  );
}

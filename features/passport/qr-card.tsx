import { Download, ExternalLink, QrCode } from "lucide-react";
import { Section } from "@/components/data/section";
import { passportQrPng, passportQrSvg, passportUrl } from "@/features/passport/qr";

/** QR code printed on the pack; scanning opens the public product passport. */
export async function QrCard({ token, lotCode }: { token: string; lotCode: string }) {
  const [svg, png] = await Promise.all([passportQrSvg(token), passportQrPng(token)]);
  return (
    <Section title="Product passport QR" description="Printed on every pack · opens the public passport">
      <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
        {/* SVG markup is generated server-side by the qrcode library from our own URL */}
        <div className="size-40 shrink-0 rounded-xl border border-border bg-white p-2 [&_svg]:h-full [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="grid gap-2 text-sm">
          <p className="flex items-center gap-2 font-medium"><QrCode className="size-4 text-primary" />Lot {lotCode}</p>
          <p className="text-xs break-all text-muted-foreground">{passportUrl(token)}</p>
          <a href={`/verify/${token}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-primary hover:underline"><ExternalLink className="size-3.5" />Open public passport</a>
          <a href={png} download={`foodtrace-${lotCode}-qr.png`} className="inline-flex items-center gap-1 text-primary hover:underline"><Download className="size-3.5" />Download QR (PNG)</a>
        </div>
      </div>
    </Section>
  );
}

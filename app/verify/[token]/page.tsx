import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getPassport } from "@/features/passport/data";
import { PassportView } from "@/features/passport/passport-view";

export const metadata: Metadata = { title: "Product passport" };

async function Passport({ params }: { params: PageProps<"/verify/[token]">["params"] }) {
  const { token } = await params;
  const p = await getPassport(token);
  if (!p) notFound();
  return <PassportView p={p} />;
}

export default function Page({ params }: PageProps<"/verify/[token]">) {
  return (
    <Suspense fallback={<div className="grid min-h-svh place-items-center text-sm text-muted-foreground">Verifying product…</div>}>
      <Passport params={params} />
    </Suspense>
  );
}


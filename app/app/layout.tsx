import { Suspense } from "react";
import { Chrome, ChromeSkeleton } from "@/components/app-shell/chrome";

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <Suspense fallback={<ChromeSkeleton />}>
        <Chrome />
      </Suspense>
      <main id="main" className="min-w-0 px-4 pt-20 pb-16 sm:px-8 lg:px-10 lg:pt-10">
        <div className="mx-auto max-w-[1400px]">{children}</div>
      </main>
    </div>
  );
}

import { Logo } from "@/components/brand/logo";
import { FieldLines } from "@/features/auth/field-lines";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-forest text-ivory lg:flex lg:flex-col lg:justify-between lg:p-12">
        <FieldLines />
        <Logo className="relative text-sage [&_span]:text-ivory" />
        <div className="relative max-w-md">
          <p className="font-heading text-[2.6rem] leading-[1.08] tracking-tight">
            Every ingredient has a story. Every product has a history.
          </p>
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-sage">
            Trace any lot from the field it was harvested in to the shelf it was sold from — and act in minutes
            when something goes wrong.
          </p>
        </div>
        <p className="relative text-xs text-sage/80">Farm · Supplier · Factory · Warehouse · Retailer</p>
      </aside>
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Logo className="lg:hidden" />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}

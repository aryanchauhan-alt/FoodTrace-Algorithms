import { Breadcrumbs, type Crumb } from "@/components/app-shell/breadcrumbs";
import { Reveal } from "@/components/motion/reveal";

export function PageHeader({
  title, description, crumbs, actions,
}: { title: string; description?: string; crumbs: Crumb[]; actions?: React.ReactNode }) {
  return (
    <Reveal className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <Breadcrumbs items={[{ label: "FoodTrace", href: "/app" }, ...crumbs]} />
        <h1 className="display mt-3 text-4xl sm:text-5xl lg:text-6xl">{title}</h1>
        {description && <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
    </Reveal>
  );
}

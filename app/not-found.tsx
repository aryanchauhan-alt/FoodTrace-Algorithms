import { ButtonLink } from "@/components/ui/button-link";

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center px-6">
      <div className="max-w-md text-center">
        <p className="font-mono text-xs text-muted-foreground">404</p>
        <h1 className="mt-3 font-heading text-4xl tracking-tight">This trail goes cold.</h1>
        <p className="mt-3 text-sm text-muted-foreground">The page you were looking for doesn&rsquo;t exist or has moved.</p>
        <ButtonLink href="/" className="mt-8">Back to FoodTrace</ButtonLink>
      </div>
    </main>
  );
}

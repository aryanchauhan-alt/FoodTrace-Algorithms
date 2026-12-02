import Link from "next/link";

/** Inline text link used inside tables and key-value grids. */
export function TL({ href, children }: { href: string | null | undefined; children: React.ReactNode }) {
  if (!href) return <>{children}</>;
  return <Link href={href} className="font-medium underline-offset-4 hover:text-primary hover:underline">{children}</Link>;
}

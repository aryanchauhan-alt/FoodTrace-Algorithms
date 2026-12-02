import { EmptyState } from "@/components/data/empty-state";

export type SimpleColumn<T> = { header: string; cell: (row: T) => React.ReactNode; className?: string };

/** Server-rendered table for short related-record lists on detail pages. */
export function SimpleTable<T>({ rows, columns, caption, empty = "No records", rowKey }: {
  rows: T[]; columns: SimpleColumn<T>[]; caption: string; empty?: string; rowKey: (r: T) => string;
}) {
  if (!rows.length) return <EmptyState title={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border">
            {columns.map((c) => <th key={c.header} scope="col" className="h-9 px-4 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">{c.header}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} className="border-b border-border/70 last:border-0">
              {columns.map((c) => <td key={c.header} className={c.className ?? "px-4 py-2.5 whitespace-nowrap"}>{c.cell(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

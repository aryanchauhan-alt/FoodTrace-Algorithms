"use client";

import { useMemo, useState } from "react";
import { columnHelper, DataTable } from "@/components/data/data-table";
import { selectClass } from "@/components/forms/form-dialog";
import { Code, StatusBadge } from "@/components/data/status-badge";
import { fmtDate, fmtInt, humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

export type RecallSummaryRow = {
  id: string | null;
  recall_code: string | null;
  title: string | null;
  hazard_type: string | null;
  severity: string | null;
  status: string | null;
  is_simulation: boolean | null;
  opened_at: string | null;
  activated_at: string | null;
  closed_at: string | null;
  lots_affected: number | null;
  units_affected: number | null;
  units_recovered: number | null;
};

const h = columnHelper<RecallSummaryRow>();
const cols = h.columns([
  h.accessor("recall_code", { header: "Recall", cell: (c) => <Code>{c.getValue()}</Code> }),
  h.accessor("title", { header: "Title", cell: (c) => <span className="font-medium">{c.getValue()}</span> }),
  h.accessor("hazard_type", { header: "Hazard", cell: (c) => humanize(c.getValue()) }),
  h.accessor("severity", { header: "Severity", cell: (c) => <StatusBadge status={c.getValue()} /> }),
  h.accessor("opened_at", { header: "Opened", cell: (c) => fmtDate(c.getValue()) }),
  h.accessor(
    (r) => (r.units_affected ? `${fmtInt(r.units_recovered)} / ${fmtInt(r.units_affected)}` : "—"),
    { id: "recovered", header: "Recovered" },
  ),
  h.accessor("status", { header: "Status", cell: (c) => <StatusBadge status={c.getValue()} /> }),
]);

export function RecallsTable({ rows }: { rows: RecallSummaryRow[] }) {
  const [status, setStatus] = useState("");
  const [severity, setSeverity] = useState("");

  const statusOptions = useMemo(
    () => [...new Set(rows.map((r) => r.status).filter(Boolean) as string[])].sort(),
    [rows],
  );
  const severityOptions = useMemo(
    () => [...new Set(rows.map((r) => r.severity).filter(Boolean) as string[])].sort(),
    [rows],
  );

  const filtered = useMemo(
    () =>
      rows.filter((r) => (!status || r.status === status) && (!severity || r.severity === severity)),
    [rows, status, severity],
  );

  const toolbar = (
    <>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        Status
        <select className={cn(selectClass, "h-8 w-32")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {statusOptions.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
        </select>
      </label>
      <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
        Severity
        <select className={cn(selectClass, "h-8 w-28")} value={severity} onChange={(e) => setSeverity(e.target.value)}>
          <option value="">All</option>
          {severityOptions.map((o) => <option key={o} value={o}>{humanize(o)}</option>)}
        </select>
      </label>
    </>
  );

  return (
    <DataTable
      caption="Recalls"
      data={filtered}
      columns={cols}
      toolbar={toolbar}
      dateFilter={{
        defaultField: "opened",
        fields: [
          { key: "opened", label: "Opened" },
          { key: "activated", label: "Activated" },
          { key: "closed", label: "Closed" },
        ],
        getDate: (r, f) =>
          f === "activated" ? r.activated_at : f === "closed" ? r.closed_at : r.opened_at,
      }}
      searchPlaceholder="Search recall code, title, hazard…"
      emptyTitle="No recalls on record"
    />
  );
}

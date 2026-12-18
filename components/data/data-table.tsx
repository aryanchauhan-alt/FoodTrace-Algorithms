"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createColumnHelper,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  globalFilteringFeature,
  columnFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/data/empty-state";
import { DateFilterBar, type DateFieldOption } from "@/components/data/date-filter";
import { EMPTY_DATE_RANGE, formatDateRangeLabel, isDateFilterActive, isInDateRange, type DateRangeValue } from "@/lib/date-filter";
import { cn } from "@/lib/utils";

/** One feature registry for every FoodTrace table (module scope keeps row models stable). */
export const tableFeats = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns,
  sortFns,
});
export type TableFeats = typeof tableFeats;
export type Columns<T extends RowData> = ColumnDef<TableFeats, T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any

export const columnHelper = <T extends RowData>() => createColumnHelper<TableFeats, T>();

export type DateFilterConfig<T extends RowData> = {
  getDate: (row: T, field: string) => string | Date | null | undefined;
  fields?: DateFieldOption[];
  defaultField?: string;
};

export function DataTable<T extends RowData>({
  data,
  columns,
  searchPlaceholder = "Search…",
  pageSize = 15,
  toolbar,
  dateFilter,
  emptyTitle = "Nothing here yet",
  emptyDescription,
  onRowHref,
  caption,
}: {
  data: T[];
  columns: Columns<T>;
  searchPlaceholder?: string;
  pageSize?: number;
  toolbar?: React.ReactNode;
  dateFilter?: DateFilterConfig<T>;
  emptyTitle?: string;
  emptyDescription?: string;
  onRowHref?: (row: T) => string;
  caption: string;
}) {
  const router = useRouter();
  const [globalFilter, setGlobalFilter] = useState("");
  const [sorting, setSorting] = useState<{ id: string; desc: boolean }[]>([]);
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize });
  const [dateRange, setDateRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [dateField, setDateField] = useState(() => dateFilter?.defaultField ?? dateFilter?.fields?.[0]?.key ?? "default");
  const stableColumns = useMemo(() => columns, [columns]);

  const activeDate = isDateFilterActive(dateRange);
  const dateFilteredData = useMemo(() => {
    if (!dateFilter || !activeDate) return data;
    return data.filter((row) => isInDateRange(dateFilter.getDate(row, dateField), dateRange));
  }, [data, dateFilter, activeDate, dateField, dateRange]);

  const handleDateRangeChange = (next: DateRangeValue) => {
    setDateRange(next);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };

  const handleDateFieldChange = (field: string) => {
    setDateField(field);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };

  const table = useTable({
    features: tableFeats,
    columns: stableColumns,
    data: dateFilteredData,
    state: { globalFilter, sorting, pagination },
    onGlobalFilterChange: (u) => {
      setGlobalFilter((prev) => (typeof u === "function" ? u(prev) : u) ?? "");
      setPagination((p) => ({ ...p, pageIndex: 0 }));
    },
    onSortingChange: (u) => setSorting((prev) => (typeof u === "function" ? u(prev) : u)),
    onPaginationChange: (u) => setPagination((prev) => (typeof u === "function" ? u(prev) : u)),
    globalFilterFn: "includesString",
  });

  const rows = table.getRowModel().rows;
  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = Math.max(1, table.getPageCount());

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-3 border-b border-border p-3 xl:flex-row xl:items-center xl:justify-between">
        <label className="relative w-full xl:max-w-xs">
          <span className="sr-only">{searchPlaceholder}</span>
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={globalFilter} onChange={(e) => table.setGlobalFilter(e.target.value)}
                 placeholder={searchPlaceholder} className="h-9 pl-8" />
        </label>
        {(dateFilter || toolbar) && (
          <div className="flex flex-wrap items-center gap-2.5">
            {dateFilter && (
              <DateFilterBar
                value={dateRange}
                onChange={handleDateRangeChange}
                dateFields={dateFilter.fields}
                dateField={dateField}
                onDateFieldChange={handleDateFieldChange}
              />
            )}
            {toolbar}
          </div>
        )}
      </div>

      {data.length === 0 ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{caption}</caption>
              <thead>
                {table.getHeaderGroups().map((group) => (
                  <tr key={group.id} className="border-b border-border">
                    {group.headers.map((header) => {
                      const sortable = header.column.getCanSort();
                      const dir = header.column.getIsSorted();
                      return (
                        <th key={header.id} scope="col"
                            aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                            className="h-10 px-3 text-left text-xs font-medium whitespace-nowrap text-muted-foreground">
                          {header.isPlaceholder ? null : sortable ? (
                            <button type="button" onClick={header.column.getToggleSortingHandler()}
                                    className="-mx-1 inline-flex items-center gap-1 rounded px-1 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                              <table.FlexRender header={header} />
                              {dir === "asc" ? <ArrowUp className="size-3" /> : dir === "desc" ? <ArrowDown className="size-3" /> : <ChevronsUpDown className="size-3 opacity-40" />}
                            </button>
                          ) : (
                            <table.FlexRender header={header} />
                          )}
                        </th>
                      );
                    })}
                  </tr>
                ))}
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={stableColumns.length} className="px-3 py-10 text-center text-sm text-muted-foreground">
                      <div className="flex flex-col items-center gap-2">
                        <span>
                          {activeDate && globalFilter
                            ? `No rows match “${globalFilter}” within ${formatDateRangeLabel(dateRange)}.`
                            : activeDate
                              ? `No records found for ${formatDateRangeLabel(dateRange)}.`
                              : `No rows match “${globalFilter}”.`}
                        </span>
                        {(activeDate || globalFilter) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setDateRange(EMPTY_DATE_RANGE);
                              table.setGlobalFilter("");
                            }}
                          >
                            Reset filters
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : rows.map((row) => {
                  const href = onRowHref?.(row.original);
                  return (
                    <tr key={row.id}
                        className={cn("border-b border-border/70 last:border-0 transition-colors", href && "cursor-pointer hover:bg-muted/50")}
                        onClick={href ? (e) => { if (!(e.target as HTMLElement).closest("a,button")) router.push(href); } : undefined}>
                      {row.getAllCells().map((cell) => (
                        <td key={cell.id} className="px-3 py-2.5 align-middle whitespace-nowrap">
                          <table.FlexRender cell={cell} />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-xs text-muted-foreground">
            <span>{filteredCount.toLocaleString("en-IN")} {filteredCount === 1 ? "record" : "records"}</span>
            <div className="flex items-center gap-2">
              <span>Page {pagination.pageIndex + 1} of {pageCount}</span>
              <Button variant="outline" size="icon-sm" aria-label="Previous page"
                      onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}><ChevronLeft /></Button>
              <Button variant="outline" size="icon-sm" aria-label="Next page"
                      onClick={() => table.nextPage()} disabled={!table.getCanNextPage()}><ChevronRight /></Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta, SortOrder } from '@keystone/shared';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { EmptyState, ErrorState, TableSkeleton } from './states';

export interface Column<T> {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** When set, the header becomes a sort toggle for this server-side sort key. */
  sortKey?: string;
  className?: string;
  headerClassName?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  getRowId: (row: T) => string;
  isLoading?: boolean;
  error?: unknown;
  onRetry?: () => void;
  sort?: { sortBy: string; sortOrder: SortOrder };
  onSortChange?: (sortBy: string, sortOrder: SortOrder) => void;
  meta?: PaginationMeta;
  onPageChange?: (page: number) => void;
  empty?: ReactNode;
  caption: string;
}

/** Server-driven table: sorting and pagination are delegated to the API via callbacks. */
export function DataTable<T>({
  columns,
  rows,
  getRowId,
  isLoading,
  error,
  onRetry,
  sort,
  onSortChange,
  meta,
  onPageChange,
  empty,
  caption,
}: DataTableProps<T>) {
  if (error) return <ErrorState error={error} onRetry={onRetry} />;

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
      {isLoading && !rows ? (
        <TableSkeleton columns={Math.min(columns.length, 5)} />
      ) : rows && rows.length === 0 ? (
        <div className="p-4">
          {empty ?? <EmptyState title="Nothing here yet" className="border-0" />}
        </div>
      ) : (
        <Table aria-label={caption} aria-busy={isLoading || undefined}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {columns.map((col) => {
                const active = sort?.sortBy === col.sortKey;
                const ariaSort = active
                  ? sort?.sortOrder === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : col.sortKey
                    ? 'none'
                    : undefined;
                return (
                  <TableHead key={col.id} className={col.headerClassName} aria-sort={ariaSort}>
                    {col.sortKey && onSortChange ? (
                      <button
                        type="button"
                        className="-ml-1 inline-flex items-center gap-1 rounded px-1 uppercase hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                        onClick={() =>
                          onSortChange(
                            col.sortKey!,
                            active && sort?.sortOrder === 'asc' ? 'desc' : 'asc',
                          )
                        }
                      >
                        {col.header}
                        {active ? (
                          sort?.sortOrder === 'asc' ? (
                            <ArrowUp className="size-3" />
                          ) : (
                            <ArrowDown className="size-3" />
                          )
                        ) : (
                          <ArrowUpDown className="size-3 opacity-40" />
                        )}
                      </button>
                    ) : (
                      col.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody className={cn(isLoading && 'opacity-60 transition-opacity')}>
            {rows?.map((row) => (
              <TableRow key={getRowId(row)}>
                {columns.map((col) => (
                  <TableCell key={col.id} className={col.className}>
                    {col.cell(row)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {meta && onPageChange && meta.total > 0 && (
        <Pagination meta={meta} onPageChange={onPageChange} />
      )}
    </div>
  );
}

export function Pagination({
  meta,
  onPageChange,
}: {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
}) {
  const from = (meta.page - 1) * meta.pageSize + 1;
  const to = Math.min(meta.page * meta.pageSize, meta.total);
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-4 border-t px-4 py-3 text-sm text-muted-foreground"
    >
      <span>
        Showing <span className="font-medium text-foreground">{from}</span>–
        <span className="font-medium text-foreground">{to}</span> of{' '}
        <span className="font-medium text-foreground">{meta.total}</span>
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(meta.page - 1)}
          disabled={meta.page <= 1}
          aria-label="Previous page"
        >
          <ChevronLeft /> Prev
        </Button>
        <span className="tabular-nums">
          {meta.page} / {meta.totalPages}
        </span>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(meta.page + 1)}
          disabled={meta.page >= meta.totalPages}
          aria-label="Next page"
        >
          Next <ChevronRight />
        </Button>
      </div>
    </nav>
  );
}

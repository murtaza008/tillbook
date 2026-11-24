import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react';
import { flexRender, tableFeatures, useTable } from '@tanstack/react-table';
import { cn } from '@/lib/cn';
import { Button } from './Button';
import { SkeletonText } from './Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from './Table';

// Core row model only: paging, sorting and search all happen on the server.
const features = tableFeatures({});
const EMPTY = [];
const SKELETON_WIDTHS = ['w-40', 'w-24', 'w-32', 'w-20', 'w-16', 'w-28'];

function parseSort(sort) {
  if (!sort) return { key: null, desc: false };
  return sort.startsWith('-') ? { key: sort.slice(1), desc: true } : { key: sort, desc: false };
}

function SortableHeader({ label, active, desc, align, onClick }) {
  const Icon = !active ? ChevronsUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        '-mx-1 inline-flex items-center gap-1 rounded-sm px-1 py-0.5 hover:text-fg',
        active && 'text-fg',
        align === 'right' && 'flex-row-reverse',
      )}
    >
      {label}
      <Icon
        size={13}
        strokeWidth={1.75}
        aria-hidden="true"
        className={cn(!active && 'text-fg-faint')}
      />
    </button>
  );
}

/**
 * Server-driven table.
 *
 * columns: TanStack column defs. Extra options:
 *   enableSorting: true            → header becomes a sort toggle (sort key = column id)
 *   meta: { align, className, headerClassName, sortKey, sortDescFirst }
 *
 * State lives in the URL (see useListParams); this component only renders and reports.
 */
export function DataTable({
  columns,
  data,
  total = 0,
  page = 1,
  limit = 25,
  sort,
  onSortChange,
  onPageChange,
  isLoading = false,
  isFetching = false,
  onRowClick,
  getRowId = (row) => row.id,
  rowLabel,
  empty,
  label,
  className,
}) {
  const table = useTable({ features, columns, data: data ?? EMPTY, getRowId });
  const current = parseSort(sort);
  const rows = table.getRowModel().rows;
  const columnCount = columns.length;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);

  const toggleSort = (key, descFirst) => {
    if (current.key !== key) onSortChange?.(descFirst ? `-${key}` : key);
    else onSortChange?.(current.desc ? key : `-${key}`);
  };

  return (
    <div className={cn('flex flex-col gap-3', className)}>
      <TableContainer className="max-h-[calc(100dvh-15rem)]">
        <Table aria-label={label} aria-busy={isLoading || isFetching || undefined}>
          <THead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const def = header.column.columnDef;
                  const meta = def.meta ?? {};
                  const key = meta.sortKey ?? header.column.id;
                  const sortable = def.enableSorting === true && Boolean(onSortChange);
                  const active = sortable && current.key === key;
                  const content = header.isPlaceholder
                    ? null
                    : flexRender(def.header, header.getContext());
                  return (
                    <TH
                      key={header.id}
                      align={meta.align}
                      className={meta.headerClassName}
                      aria-sort={active ? (current.desc ? 'descending' : 'ascending') : undefined}
                    >
                      {sortable ? (
                        <SortableHeader
                          label={content}
                          active={active}
                          desc={current.desc}
                          align={meta.align}
                          onClick={() => toggleSort(key, meta.sortDescFirst)}
                        />
                      ) : (
                        content
                      )}
                    </TH>
                  );
                })}
              </tr>
            ))}
          </THead>
          <TBody
            className={cn(
              'transition-opacity duration-150',
              isFetching && !isLoading && 'opacity-60',
            )}
          >
            {isLoading &&
              Array.from({ length: 8 }, (_, i) => (
                <TR key={`skeleton-${i}`}>
                  {columns.map((column, c) => (
                    <TD key={column.id ?? column.accessorKey ?? c} align={column.meta?.align}>
                      <SkeletonText
                        className={cn(
                          SKELETON_WIDTHS[(i + c) % SKELETON_WIDTHS.length],
                          column.meta?.align === 'right' && 'ml-auto w-14',
                        )}
                      />
                    </TD>
                  ))}
                </TR>
              ))}

            {!isLoading && rows.length === 0 && (
              <tr>
                <td colSpan={columnCount}>{empty}</td>
              </tr>
            )}

            {!isLoading &&
              rows.map((row, index) => (
                <TR
                  key={row.id}
                  className="animate-rise-in"
                  style={{ animationDelay: `${Math.min(index, 15) * 18}ms` }}
                  interactive={Boolean(onRowClick)}
                  tabIndex={onRowClick ? 0 : undefined}
                  aria-label={onRowClick && rowLabel ? rowLabel(row.original) : undefined}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === 'Enter' && event.target === event.currentTarget) {
                            onRowClick(row.original);
                          }
                        }
                      : undefined
                  }
                >
                  {row.getAllCells().map((cell) => {
                    const meta = cell.column.columnDef.meta ?? {};
                    return (
                      <TD
                        key={cell.id}
                        align={meta.align}
                        numeric={meta.numeric}
                        className={meta.className}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TD>
                    );
                  })}
                </TR>
              ))}
          </TBody>
        </Table>
      </TableContainer>

      {onPageChange && total > 0 && (
        <div className="flex items-center justify-between gap-3 text-sm text-fg-muted">
          <p className="tabular-nums" aria-live="polite">
            {from}–{to} of {total}
          </p>
          <div className="flex items-center gap-2">
            <span className="tabular-nums">
              Page {page} of {pageCount}
            </span>
            <Button
              size="icon-sm"
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft strokeWidth={1.75} />
            </Button>
            <Button
              size="icon-sm"
              aria-label="Next page"
              disabled={page >= pageCount}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Wrap interactive cell content so clicks don't also open the row. */
export function CellActions({ children, className }) {
  return (
    <div
      className={cn('flex justify-end', className)}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {children}
    </div>
  );
}

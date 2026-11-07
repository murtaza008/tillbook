import { useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { Alert } from '@/components/ui/Alert';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { SegmentedList, SegmentedTrigger, Tabs } from '@/components/ui/Tabs';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';

const PAGE_SIZE = 50;

const ACTION_BADGE = {
  create: { tone: 'accent', label: 'New' },
  update: { tone: 'outline', label: 'Update' },
  skip: { tone: 'neutral', label: 'Skip' },
  error: { tone: 'danger', label: 'Problem' },
};

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'error', label: 'Problems' },
  { value: 'create', label: 'New' },
  { value: 'update', label: 'Updates' },
  { value: 'skip', label: 'Skipped' },
];

function Stat({ label, value, tone }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-surface px-4 py-3">
      <span className="text-sm text-fg-muted">{label}</span>
      <span className={cn('text-xl font-semibold tabular-nums', tone)}>{value}</span>
    </div>
  );
}

function QuantityCell({ row }) {
  const { quantity } = row.values;
  if (quantity === null) return <span className="text-fg-faint">—</span>;
  if (row.action === 'update' && row.currentStock !== null && row.currentStock !== quantity) {
    return (
      <span className="inline-flex items-center gap-1 tabular-nums">
        <span className="text-fg-muted">{row.currentStock}</span>
        <ArrowRight size={12} strokeWidth={1.75} aria-label="becomes" className="text-fg-faint" />
        {quantity}
      </span>
    );
  }
  return <span className="tabular-nums">{quantity}</span>;
}

function Notes({ row }) {
  if (!row.errors.length && !row.warnings.length && !row.reasons.length) {
    return <span className="text-fg-faint">—</span>;
  }
  return (
    <ul className="flex flex-col gap-0.5 text-sm">
      {row.errors.map((e) => (
        <li key={e} className="text-danger">
          {e}
        </li>
      ))}
      {row.warnings.map((w) => (
        <li key={w} className="text-warning">
          {w}
        </li>
      ))}
      {row.reasons.map((r) => (
        <li key={r} className="text-fg-muted">
          {r}
        </li>
      ))}
    </ul>
  );
}

/** What will happen to every row, before anything is saved. */
export function PreviewStep({ preview, quantityMode, onBack, onImport, pending, error }) {
  const { format } = useMoney();
  const { summary, rows, newCategories } = preview;
  const [filter, setFilter] = useState(summary.error > 0 ? 'error' : 'all');
  const [page, setPage] = useState(1);

  const visible = filter === 'all' ? rows : rows.filter((r) => r.action === filter);
  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const pageRows = visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const importable = summary.create + summary.update;
  const counts = { all: rows.length, ...summary };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="New products" value={summary.create} tone="text-accent" />
        <Stat label="Updates" value={summary.update} />
        <Stat label="Skipped" value={summary.skip} tone="text-fg-secondary" />
        <Stat
          label="With problems"
          value={summary.error}
          tone={summary.error ? 'text-danger' : 'text-fg-secondary'}
        />
      </div>

      {summary.error > 0 && (
        <Alert tone="warning">
          {summary.error} row{summary.error === 1 ? ' has' : 's have'} problems and will be skipped.
          Fix them in your file and upload it again, or import the rest now.
        </Alert>
      )}
      {newCategories.length > 0 && (
        <Alert tone="neutral">
          {newCategories.length} new categor{newCategories.length === 1 ? 'y' : 'ies'} will be
          created: {newCategories.join(', ')}.
        </Alert>
      )}

      <Tabs
        value={filter}
        onValueChange={(v) => {
          setFilter(v);
          setPage(1);
        }}
      >
        <SegmentedList aria-label="Show rows">
          {FILTERS.map((f) => (
            <SegmentedTrigger key={f.value} value={f.value}>
              {f.label}
              <span className="ml-1.5 text-fg-muted tabular-nums">{counts[f.value]}</span>
            </SegmentedTrigger>
          ))}
        </SegmentedList>
      </Tabs>

      <TableContainer className="max-h-[calc(100dvh-24rem)] min-h-40">
        <Table aria-label="Import preview">
          <THead>
            <tr>
              <TH className="w-14" align="right">
                Row
              </TH>
              <TH className="w-24">Status</TH>
              <TH>Product</TH>
              <TH>Category</TH>
              <TH align="right">Cost</TH>
              <TH align="right">Price</TH>
              <TH align="right">{quantityMode === 'add' ? 'Add qty' : 'Qty'}</TH>
              <TH className="w-80">Notes</TH>
            </tr>
          </THead>
          <TBody>
            {pageRows.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-fg-muted">
                  No rows in this group.
                </td>
              </tr>
            )}
            {pageRows.map((row) => {
              const badge = ACTION_BADGE[row.action];
              const v = row.values;
              return (
                <TR key={row.row} className="align-top">
                  <TD numeric className="text-fg-muted">
                    {row.row}
                  </TD>
                  <TD>
                    <Badge tone={badge.tone}>{badge.label}</Badge>
                  </TD>
                  <TD>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate">
                        {v.name || <span className="text-fg-faint">No name</span>}
                      </span>
                      <span className="truncate font-mono text-xs text-fg-muted">
                        {v.sku ?? '—'}
                        {v.barcode && ` · ${v.barcode}`}
                      </span>
                    </div>
                  </TD>
                  <TD className="text-fg-secondary">{v.category}</TD>
                  <TD numeric>{v.buyingPrice === null ? '—' : format(v.buyingPrice)}</TD>
                  <TD numeric>{v.sellingPrice === null ? '—' : format(v.sellingPrice)}</TD>
                  <TD align="right">
                    <QuantityCell row={row} />
                  </TD>
                  <TD>
                    <Notes row={row} />
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </TableContainer>

      {pageCount > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-fg-muted">
          <span className="tabular-nums">
            Page {page} of {pageCount}
          </span>
          <Button
            size="icon-sm"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            <ChevronLeft strokeWidth={1.75} />
          </Button>
          <Button
            size="icon-sm"
            aria-label="Next page"
            disabled={page >= pageCount}
            onClick={() => setPage(page + 1)}
          >
            <ChevronRight strokeWidth={1.75} />
          </Button>
        </div>
      )}

      {error && <Alert>{error}</Alert>}

      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <Button variant="ghost" onClick={onBack}>
          Back to columns
        </Button>
        <Button variant="primary" disabled={importable === 0} loading={pending} onClick={onImport}>
          {importable === 0
            ? 'Nothing to import'
            : `Import ${importable} product${importable === 1 ? '' : 's'}`}
        </Button>
      </div>
    </div>
  );
}

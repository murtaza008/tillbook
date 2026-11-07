import { CircleCheck } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/Button';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';

export function DoneStep({ result, onAgain }) {
  const imported = result.created + result.updated;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
        <CircleCheck
          size={20}
          strokeWidth={1.75}
          className="mt-0.5 shrink-0 text-accent"
          aria-hidden="true"
        />
        <div className="flex flex-col gap-1">
          <h2 className="text-md font-semibold">
            {imported > 0 ? `Import ${result.number} is done` : 'Nothing was imported'}
          </h2>
          <p className="text-fg-secondary">
            {result.created} created · {result.updated} updated · {result.skipped.length} skipped
            {result.stockMovements > 0 &&
              ` · ${result.stockMovements} stock movement${result.stockMovements === 1 ? '' : 's'} recorded`}
            {result.newCategories.length > 0 &&
              ` · ${result.newCategories.length} new categor${result.newCategories.length === 1 ? 'y' : 'ies'}`}
          </p>
        </div>
      </div>

      {result.skipped.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="text-base font-semibold">Skipped rows</h3>
          <TableContainer className="max-h-96">
            <Table aria-label="Skipped rows">
              <THead>
                <tr>
                  <TH className="w-14" align="right">
                    Row
                  </TH>
                  <TH>Product</TH>
                  <TH>Reason</TH>
                </tr>
              </THead>
              <TBody>
                {result.skipped.map((s) => (
                  <TR key={s.row}>
                    <TD numeric className="text-fg-muted">
                      {s.row}
                    </TD>
                    <TD>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate">{s.name || '—'}</span>
                        <span className="font-mono text-xs text-fg-muted">{s.sku ?? '—'}</span>
                      </div>
                    </TD>
                    <TD className="text-fg-secondary">{s.reasons.join('; ')}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        </section>
      )}

      <div className="flex items-center gap-2">
        <Button variant="primary" asChild>
          <Link to="/products">View products</Link>
        </Button>
        <Button onClick={onAgain}>Import another file</Button>
      </div>
    </div>
  );
}

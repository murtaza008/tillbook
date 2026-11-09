import { RadioGroup } from 'radix-ui';
import { IMPORT_FIELDS } from '@tillbook/shared/import';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { FieldLabel } from '@/components/ui/Field';
import { Select } from '@/components/ui/Select';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { cn } from '@/lib/cn';

const NONE = 'none';

const columnLetter = (index) => {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const r = (n - 1) % 26;
    out = String.fromCharCode(65 + r) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
};

const display = (value) =>
  value === null || value === undefined || value === '' ? '' : String(value);

function ChoiceCards({ label, value, onChange, options }) {
  return (
    <div className="flex flex-col gap-1.5">
      <FieldLabel id={`${label}-label`}>{label}</FieldLabel>
      <RadioGroup.Root
        aria-labelledby={`${label}-label`}
        value={value}
        onValueChange={onChange}
        className="grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        {options.map((o) => (
          <RadioGroup.Item
            key={o.value}
            value={o.value}
            className={cn(
              'flex flex-col items-start gap-0.5 rounded-md border border-border-strong bg-surface px-3 py-2.5 text-left',
              'transition-colors duration-150 hover:border-fg-faint',
              'data-[state=checked]:border-accent data-[state=checked]:bg-accent-tint/50',
            )}
          >
            <span className="font-medium">{o.label}</span>
            <span className="text-sm text-fg-muted">{o.hint}</span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
    </div>
  );
}

/** Choose which column holds each field, and how existing products are treated. */
export function MapStep({ parsed, settings, onChange, onBack, onContinue, pending, error }) {
  const { headers, rows } = parsed;
  const { mapping, mode, quantityMode } = settings;
  const sampleRows = rows.slice(0, 3);

  const columnOptions = [
    { value: NONE, label: 'Not in my file' },
    ...headers.map((h, i) => ({
      value: String(i),
      label: h ? `${h} (column ${columnLetter(i)})` : `Column ${columnLetter(i)}`,
    })),
  ];

  const setColumn = (field, value) => {
    const next = { ...mapping };
    if (value === NONE) delete next[field];
    else {
      const index = Number(value);
      // A column can feed one field: take it away from any other field first.
      for (const [key, col] of Object.entries(next)) if (col === index) delete next[key];
      next[field] = index;
    }
    onChange({ ...settings, mapping: next });
  };

  const missing = IMPORT_FIELDS.filter((f) => f.required && mapping[f.key] === undefined);

  return (
    <div className="flex flex-col gap-5">
      <p className="text-fg-secondary">
        We found {headers.length} columns and {rows.length} product row
        {rows.length === 1 ? '' : 's'} in{' '}
        <span className="font-medium text-fg">{parsed.fileName}</span>
        {parsed.sheetName ? ` (sheet “${parsed.sheetName}”)` : ''}. Check that each field points to
        the right column.
      </p>

      <TableContainer>
        <Table>
          <THead sticky={false}>
            <tr>
              <TH className="w-56">Tillbook field</TH>
              <TH className="w-72">Column in your file</TH>
              <TH>First values</TH>
            </tr>
          </THead>
          <TBody>
            {IMPORT_FIELDS.map((field) => {
              const col = mapping[field.key];
              const samples =
                col === undefined
                  ? []
                  : sampleRows.map((r) => display(r.cells[col])).filter(Boolean);
              const unmappedRequired = field.required && col === undefined;
              return (
                <TR key={field.key}>
                  <TD>
                    <div className="flex flex-col">
                      <span className="font-medium">
                        {field.label}
                        {field.required && (
                          <span className="ml-0.5 text-fg-muted" aria-hidden="true">
                            *
                          </span>
                        )}
                      </span>
                      {field.hint && <span className="text-xs text-fg-muted">{field.hint}</span>}
                    </div>
                  </TD>
                  <TD>
                    <Select
                      aria-label={`Column for ${field.label}`}
                      aria-invalid={unmappedRequired || undefined}
                      value={col === undefined ? NONE : String(col)}
                      onValueChange={(v) => setColumn(field.key, v)}
                      options={columnOptions}
                    />
                  </TD>
                  <TD className="text-fg-secondary">
                    {samples.length > 0 ? (
                      <span className="truncate font-mono text-sm">{samples.join(' · ')}</span>
                    ) : (
                      <span className="text-fg-muted">{col === undefined ? '—' : 'Empty'}</span>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
      </TableContainer>

      <ChoiceCards
        label="Products that already exist"
        value={mode}
        onChange={(v) => onChange({ ...settings, mode: v })}
        options={[
          {
            value: 'create',
            label: 'Add new products only',
            hint: 'Rows whose SKU already exists are skipped.',
          },
          {
            value: 'upsert',
            label: 'Add new and update existing',
            hint: 'Matching SKUs get the names, prices and stock from the file.',
          },
        ]}
      />

      {mapping.quantity !== undefined && (
        <ChoiceCards
          label="Quantity column means"
          value={quantityMode}
          onChange={(v) => onChange({ ...settings, quantityMode: v })}
          options={[
            { value: 'set', label: 'Units on hand now', hint: 'Stock is set to this number.' },
            {
              value: 'add',
              label: 'New units arriving',
              hint: 'This number is added to current stock.',
            },
          ]}
        />
      )}

      {missing.length > 0 && (
        <Alert tone="warning">
          Choose a column for {missing.map((f) => f.label).join(', ')} to continue.
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}

      <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
        <Button variant="ghost" onClick={onBack}>
          Choose another file
        </Button>
        <Button
          variant="primary"
          disabled={missing.length > 0}
          loading={pending}
          onClick={onContinue}
        >
          Review rows
        </Button>
      </div>
    </div>
  );
}

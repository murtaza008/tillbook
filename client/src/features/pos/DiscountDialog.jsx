import { useState } from 'react';
import { discountAmount } from '@tillbook/shared/sale';
import { parseMoney, toMajorString } from '@tillbook/shared/money';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogBody, DialogContent, DialogFooter } from '@/components/ui/Dialog';
import { Field } from '@/components/ui/Field';
import { InputGroup } from '@/components/ui/Input';
import { MoneyInput } from '@/components/ui/MoneyInput';
import { SegmentedList, SegmentedTrigger, Tabs } from '@/components/ui/Tabs';
import { useMoney } from '@/hooks/useMoney';
import { cn } from '@/lib/cn';

const PRESETS = [5, 10, 15, 20];

function initialDraft(discount, digits) {
  if (!discount) return { type: 'percent', text: '' };
  return {
    type: discount.type,
    text:
      discount.type === 'amount' ? toMajorString(discount.value, digits) : String(discount.value),
  };
}

/** Parse the typed value into a discount, or an error message. */
function readDraft(draft, base, digits, format) {
  if (draft.text.trim() === '') return { discount: null, error: null, empty: true };
  if (draft.type === 'percent') {
    const value = Number(draft.text.replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0) return { error: 'Enter a percentage above 0' };
    if (value > 100) return { error: 'Can’t be more than 100%' };
    if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-6) {
      return { error: 'Use at most 2 decimals' };
    }
    return { discount: { type: 'percent', value } };
  }
  const value = parseMoney(draft.text, digits);
  if (value === null || value <= 0) return { error: 'Enter an amount above 0' };
  if (value > base) return { error: `Can’t be more than ${format(base)}` };
  return { discount: { type: 'amount', value } };
}

function DiscountForm({ target, onApply, onClose }) {
  const { format, digits } = useMoney();
  const [draft, setDraft] = useState(() => initialDraft(target.discount, digits));
  const [touched, setTouched] = useState(false);
  const parsed = readDraft(draft, target.base, digits, format);
  const amount = parsed.discount ? discountAmount(target.base, parsed.discount) : 0;
  const showError = touched && parsed.error;

  const submit = (event) => {
    event.preventDefault();
    setTouched(true);
    if (parsed.error) return;
    onApply(parsed.discount);
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody className="flex flex-col gap-4">
        <Tabs
          value={draft.type}
          onValueChange={(type) => {
            setDraft({ type, text: '' });
            setTouched(false);
          }}
        >
          <SegmentedList aria-label="Discount type">
            <SegmentedTrigger value="percent">Percent</SegmentedTrigger>
            <SegmentedTrigger value="amount">Amount</SegmentedTrigger>
          </SegmentedList>
        </Tabs>

        <Field
          label={draft.type === 'percent' ? 'Percentage off' : 'Amount off'}
          error={showError ? parsed.error : undefined}
          hint={`Applies to ${format(target.base)}`}
        >
          {draft.type === 'percent' ? (
            <InputGroup
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              value={draft.text}
              onChange={(event) =>
                setDraft({ ...draft, text: event.target.value.replace(/[^\d.,]/g, '') })
              }
              trailing="%"
              inputClassName="h-10 text-right text-md tabular-nums"
            />
          ) : (
            <MoneyInput
              autoFocus
              value={draft.text}
              onChange={(text) => setDraft({ ...draft, text })}
              className="h-10 text-md"
            />
          )}
        </Field>

        {draft.type === 'percent' && (
          <div className="flex gap-1.5" role="group" aria-label="Common discounts">
            {PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setDraft({ type: 'percent', text: String(value) })}
                aria-pressed={draft.text === String(value)}
                className={cn(
                  'h-8 flex-1 rounded-md border text-sm font-medium tabular-nums transition-colors duration-100',
                  draft.text === String(value)
                    ? 'border-accent bg-accent-tint text-accent'
                    : 'border-border-strong bg-surface hover:bg-subtle',
                )}
              >
                {value}%
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between rounded-md bg-subtle px-3 py-2.5">
          <span className="text-fg-secondary">Takes off</span>
          <span className="font-semibold tabular-nums">
            {format(amount)}
            <span className="ml-2 font-normal text-fg-muted">→ {format(target.base - amount)}</span>
          </span>
        </div>
      </DialogBody>
      <DialogFooter className="justify-between">
        <div>
          {target.discount && (
            <Button variant="danger-ghost" onClick={() => onApply(null)}>
              Remove discount
            </Button>
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={parsed.empty && !target.discount}>
            Apply
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}

/**
 * target: { title, base (amount the discount applies to), discount (current or null) }.
 * The form remounts for each opening so it always starts from the current discount.
 */
export function DiscountDialog({ target, onApply, onOpenChange, onCloseAutoFocus }) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      {target && (
        <DialogContent
          size="sm"
          title={target.title}
          description={target.description}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          <DiscountForm
            key={target.key}
            target={target}
            onApply={onApply}
            onClose={() => onOpenChange(false)}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

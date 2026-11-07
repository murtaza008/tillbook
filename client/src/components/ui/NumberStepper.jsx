import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Whole-number field with − and + buttons, clamped to min…max. Typing is kept as a draft
 * and applied on blur or Enter.
 */
export function NumberStepper({ value, min = 0, max = Infinity, onChange, label, className }) {
  const [draft, setDraft] = useState(null);
  const clamp = (n) => Math.min(Math.max(n, min), max);
  const commit = () => {
    if (draft === null) return;
    const n = Number.parseInt(draft, 10);
    onChange(clamp(Number.isInteger(n) ? n : min));
    setDraft(null);
  };

  return (
    <div
      className={cn(
        'inline-flex h-8 items-center rounded-md border border-border-strong bg-surface',
        className,
      )}
    >
      <button
        type="button"
        onClick={() => onChange(clamp(value - 1))}
        disabled={value <= min}
        aria-label={`Decrease ${label}`}
        className="grid h-full w-8 place-items-center rounded-l-md text-fg-secondary hover:bg-subtle disabled:opacity-40"
      >
        <Minus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={draft ?? String(value)}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 5))}
        onFocus={(e) => e.target.select()}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            commit();
          }
        }}
        aria-label={label}
        className="h-full w-10 border-x border-border bg-transparent text-center font-medium tabular-nums focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:outline-none"
      />
      <button
        type="button"
        onClick={() => onChange(clamp(value + 1))}
        disabled={value >= max}
        aria-label={`Increase ${label}`}
        className="grid h-full w-8 place-items-center rounded-r-md text-fg-secondary hover:bg-subtle disabled:opacity-40"
      >
        <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </div>
  );
}

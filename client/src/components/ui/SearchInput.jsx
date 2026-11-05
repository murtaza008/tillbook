import { useEffect, useEffectEvent, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { inputBase } from './Input';

/**
 * Search box that reports changes after `delay` ms of no typing. `value` is the applied
 * search (e.g. from the URL); typing is kept locally until it settles.
 */
export function SearchInput({
  value = '',
  onChange,
  delay = 200,
  placeholder = 'Search…',
  className,
  'aria-label': ariaLabel = 'Search',
  ...props
}) {
  const [draft, setDraft] = useState(value);
  const [applied, setApplied] = useState(value);

  // Follow outside changes (e.g. "Clear filters", back button).
  if (value !== applied) {
    setApplied(value);
    setDraft(value);
  }

  const commit = useEffectEvent((next) => {
    if (next !== value) onChange(next);
  });

  useEffect(() => {
    const id = setTimeout(() => commit(draft.trim()), delay);
    return () => clearTimeout(id);
  }, [draft, delay]);

  return (
    <div className={cn('relative w-full max-w-72', className)}>
      <Search
        size={16}
        strokeWidth={1.75}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-fg-muted"
      />
      <input
        type="search"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && draft) {
            event.stopPropagation();
            setDraft('');
          }
        }}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(inputBase, 'pr-8 pl-8 [&::-webkit-search-cancel-button]:hidden')}
        {...props}
      />
      {draft && (
        <button
          type="button"
          onClick={() => setDraft('')}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-sm text-fg-muted hover:bg-hover hover:text-fg"
        >
          <X size={14} strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

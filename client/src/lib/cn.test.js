import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('keeps a custom text size and a custom text colour together', () => {
    expect(cn('text-md text-fg')).toBe('text-md text-fg');
    expect(cn('text-base text-fg-muted')).toBe('text-base text-fg-muted');
  });

  it('lets later classes win within the same group', () => {
    expect(cn('text-fg', 'text-danger')).toBe('text-danger');
    expect(cn('text-sm', 'text-md')).toBe('text-md');
    expect(cn('bg-surface', 'bg-accent-tint')).toBe('bg-accent-tint');
    expect(cn('rounded-md', 'rounded-lg')).toBe('rounded-lg');
    expect(cn('border-border', 'border-danger')).toBe('border-danger');
  });

  it('drops falsy values', () => {
    const wide = false;
    expect(cn('px-2', wide && 'px-4', null, undefined)).toBe('px-2');
  });
});

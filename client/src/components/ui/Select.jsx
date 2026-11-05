import { Check, ChevronDown } from 'lucide-react';
import { Select as S } from 'radix-ui';
import { cn } from '@/lib/cn';
import { popoverSurface } from './DropdownMenu';
import { useFieldProps } from './field-context';
import { inputBase } from './Input';

/**
 * Styled Radix select.
 *   <Select value={v} onValueChange={setV} options={[{ value, label }]} placeholder="All" />
 * Radix disallows an empty-string value, so use a sentinel like "all" for "no filter".
 */
export function Select(props) {
  const {
    value,
    defaultValue,
    onValueChange,
    options,
    placeholder,
    className,
    disabled,
    name,
    id,
    'aria-label': ariaLabel,
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
  } = useFieldProps(props);
  return (
    <S.Root
      value={value}
      defaultValue={defaultValue}
      onValueChange={onValueChange}
      disabled={disabled}
      name={name}
    >
      <S.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          inputBase,
          'inline-flex items-center justify-between gap-2 text-left data-[placeholder]:text-fg-faint',
          className,
        )}
      >
        <span className="truncate">
          <S.Value placeholder={placeholder} />
        </span>
        <S.Icon asChild>
          <ChevronDown size={16} strokeWidth={1.75} className="shrink-0 text-fg-muted" />
        </S.Icon>
      </S.Trigger>
      <S.Portal>
        <S.Content
          position="popper"
          sideOffset={4}
          className={cn(
            popoverSurface,
            'max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden',
          )}
        >
          <S.Viewport className="scrollbar-thin p-1">
            {options.map((option) => (
              <S.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className="relative flex h-8 cursor-default items-center rounded-md pr-8 pl-2 text-base outline-none select-none data-[disabled]:opacity-50 data-[highlighted]:bg-subtle"
              >
                <S.ItemText>{option.label}</S.ItemText>
                <S.ItemIndicator className="absolute right-2 text-accent">
                  <Check size={16} strokeWidth={1.75} />
                </S.ItemIndicator>
              </S.Item>
            ))}
          </S.Viewport>
        </S.Content>
      </S.Portal>
    </S.Root>
  );
}

import { useId } from 'react';
import { Label } from 'radix-ui';
import { cn } from '@/lib/cn';
import { FieldContext } from './field-context';

export function FieldLabel({ className, ...props }) {
  return (
    <Label.Root className={cn('text-sm font-medium text-fg-secondary', className)} {...props} />
  );
}

/**
 * Label + control + hint/error. The control (Input, Select, MoneyInput… at any depth,
 * e.g. inside a react-hook-form Controller) picks up id, aria-invalid and
 * aria-describedby from context, so every field is labelled without boilerplate.
 */
export function Field({ label, hint, error, required, className, children, id: idProp }) {
  const generated = useId();
  const id = idProp ?? generated;
  const messageId = `${id}-message`;
  const message = error || hint;

  return (
    <FieldContext
      value={{
        id,
        invalid: Boolean(error),
        required: Boolean(required),
        describedBy: message ? messageId : undefined,
      }}
    >
      <div className={cn('flex flex-col gap-1.5', className)}>
        {label && (
          <FieldLabel htmlFor={id}>
            {label}
            {required && (
              <span className="ml-0.5 text-fg-muted" aria-hidden="true">
                *
              </span>
            )}
          </FieldLabel>
        )}
        {children}
        {message && (
          <p
            id={messageId}
            role={error ? 'alert' : undefined}
            className={cn('text-sm', error ? 'text-danger' : 'text-fg-muted')}
          >
            {message}
          </p>
        )}
      </div>
    </FieldContext>
  );
}

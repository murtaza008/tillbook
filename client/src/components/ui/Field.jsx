import { Children, cloneElement, isValidElement, useId } from 'react';
import { Label } from 'radix-ui';
import { cn } from '@/lib/cn';

export function FieldLabel({ className, ...props }) {
  return (
    <Label.Root className={cn('text-sm font-medium text-fg-secondary', className)} {...props} />
  );
}

/**
 * Label + control + hint/error. Wires up id, aria-invalid and aria-describedby on the
 * single child control so every input is labelled without repeating boilerplate.
 */
export function Field({ label, hint, error, required, className, children, id: idProp }) {
  const generated = useId();
  const id = idProp ?? generated;
  const messageId = `${id}-message`;
  const message = error || hint;

  const control = Children.only(children);
  const enhanced = isValidElement(control)
    ? cloneElement(control, {
        id: control.props.id ?? id,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': message ? messageId : undefined,
        'aria-required': required || undefined,
      })
    : control;

  return (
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
      {enhanced}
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
  );
}

import { createContext, use } from 'react';

/** Set by <Field>; read by every input component so labels work at any nesting depth. */
export const FieldContext = createContext(null);

/**
 * Merge the surrounding Field's id and ARIA attributes into an input's props.
 * Explicit props win. Outside a Field this returns props unchanged.
 */
export function useFieldProps(props) {
  const field = use(FieldContext);
  if (!field) return props;
  return {
    ...props,
    id: props.id ?? field.id,
    'aria-invalid': props['aria-invalid'] ?? (field.invalid || undefined),
    'aria-describedby': props['aria-describedby'] ?? field.describedBy,
    'aria-required': props['aria-required'] ?? (field.required || undefined),
  };
}

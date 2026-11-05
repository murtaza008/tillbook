/**
 * Copy server validation errors ({ error: { fields } }) onto react-hook-form fields.
 * Anything without a matching field becomes the form-level "root" error.
 */
export function applyServerErrors(form, error) {
  const fields = error?.fields ?? {};
  const known = Object.keys(form.getValues());
  let placed = false;
  for (const [name, message] of Object.entries(fields)) {
    if (known.includes(name)) {
      form.setError(name, { type: 'server', message }, { shouldFocus: !placed });
      placed = true;
    }
  }
  if (!placed) {
    form.setError('root', {
      type: 'server',
      message: error?.message ?? 'Something went wrong. Try again.',
    });
  }
}

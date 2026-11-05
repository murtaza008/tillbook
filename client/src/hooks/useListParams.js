import { useSearchParams } from 'react-router';

/**
 * List state (page, sort, search, filters) kept in the URL so it survives refresh, back
 * and sharing a link. Defaults are omitted from the URL to keep it clean.
 *
 *   const [params, setParams] = useListParams({ sort: 'name', limit: 25, role: '' });
 *   setParams({ q: 'cable' })   // also resets page to 1
 */
export function useListParams(defaults) {
  const [search, setSearch] = useSearchParams();
  const all = { page: 1, limit: 25, sort: '', q: '', ...defaults };

  const values = {};
  for (const [key, fallback] of Object.entries(all)) {
    const raw = search.get(key);
    if (raw === null) values[key] = fallback;
    else if (typeof fallback === 'number') values[key] = Number(raw) > 0 ? Number(raw) : fallback;
    else values[key] = raw;
  }

  const update = (patch) => {
    setSearch(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined || value === null || value === '' || value === all[key]) {
            next.delete(key);
          } else {
            next.set(key, String(value));
          }
        }
        if (!('page' in patch)) next.delete('page');
        return next;
      },
      { replace: true },
    );
  };

  return [values, update];
}

/** Query-string object for the API, without empty values. */
export function toApiQuery(values) {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== '' && v != null));
}

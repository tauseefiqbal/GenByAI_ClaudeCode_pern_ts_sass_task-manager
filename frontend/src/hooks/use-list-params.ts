import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Keeps list state (page, search, filters, sort) in the URL so views are shareable and
 * survive reloads. Changing any filter resets pagination to page 1.
 */
export function useListParams<D extends Record<string, string>>(defaults: D) {
  const [params, setParams] = useSearchParams();
  const values = useMemo(() => {
    const out: Record<string, string> = { ...defaults };
    for (const key of Object.keys(defaults)) {
      const v = params.get(key);
      if (v !== null) out[key] = v;
    }
    return out as D;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults are static literals
  }, [params]);

  const update = useCallback(
    (patch: Partial<D>) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === '' || v === defaults[k]) next.delete(k);
            else next.set(k, String(v));
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- defaults are static literals
    [setParams],
  );

  return [values, update] as const;
}

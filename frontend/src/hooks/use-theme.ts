import { useEffect, useSyncExternalStore } from 'react';
import { useUiStore } from '@/stores/ui-store';

const query = '(prefers-color-scheme: dark)';
const subscribe = (cb: () => void) => {
  const mql = window.matchMedia(query);
  mql.addEventListener('change', cb);
  return () => mql.removeEventListener('change', cb);
};
const getSystemDark = () => window.matchMedia(query).matches;

export function useResolvedTheme(): 'light' | 'dark' {
  const theme = useUiStore((s) => s.theme);
  const systemDark = useSyncExternalStore(subscribe, getSystemDark, () => false);
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;
}

/** Synchronises the resolved theme onto <html> (a DOM side effect, hence an effect). */
export function useApplyTheme(): void {
  const resolved = useResolvedTheme();
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark');
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
}

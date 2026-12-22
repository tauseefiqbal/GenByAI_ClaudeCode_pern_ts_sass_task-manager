import { useState } from 'react';
import { useDebouncedCallback } from '@/hooks/use-debounce';
import { SearchInput } from './search-input';

/** Search box with immediate local echo and debounced propagation (e.g. into URL params). */
export function DebouncedSearch({
  value,
  onSearch,
  placeholder,
  label,
}: {
  value: string;
  onSearch: (v: string) => void;
  placeholder?: string;
  label?: string;
}) {
  const [text, setText] = useState(value);
  const [lastExternal, setLastExternal] = useState(value);
  // Adopt external resets (e.g. "Clear filters") without an effect.
  if (value !== lastExternal) {
    setLastExternal(value);
    setText(value);
  }
  const push = useDebouncedCallback(onSearch, 300);
  return (
    <SearchInput
      value={text}
      label={label}
      placeholder={placeholder}
      onChange={(v) => {
        setText(v);
        push(v.trim());
      }}
    />
  );
}

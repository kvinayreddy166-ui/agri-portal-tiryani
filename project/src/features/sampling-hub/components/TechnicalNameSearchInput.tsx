import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { CIBRC_FORMULATIONS, type CibrcFormulation } from '../data/cibrcFormulationsData';

const MAX_RESULTS = 25;

type TechnicalNameSearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  onSelect: (item: CibrcFormulation) => void;
  placeholder?: string;
  className?: string;
};

/** Normalize common spelling variants (e.g. thiomethoxam <-> thiamethoxam, chlorpyriphos <-> chlorpyrifos). */
function normalizeSearchText(input: string): string {
  return input
    .toLowerCase()
    .replace(/thio/g, 'thia')
    .replace(/phos/g, 'fos')
    .replace(/pyriphos/g, 'pyrifos')
    .replace(/[-_]/g, '');
}

function searchFormulations(query: string): CibrcFormulation[] {
  const trimmed = query.trim().toLowerCase();
  if (trimmed.length < 2) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const normTokens = tokens.map(normalizeSearchText);
  const normQuery = normalizeSearchText(trimmed);
  const scored: { item: CibrcFormulation; score: number }[] = [];

  for (const item of CIBRC_FORMULATIONS) {
    const displayLow = item.displayName.toLowerCase();
    const techLow = item.technicalName.toLowerCase();
    const displayNorm = normalizeSearchText(displayLow);
    const techNorm = normalizeSearchText(techLow);

    if (
      !normTokens.every(
        (tok, idx) =>
          displayLow.includes(tokens[idx]) ||
          techLow.includes(tokens[idx]) ||
          displayNorm.includes(tok) ||
          techNorm.includes(tok)
      )
    ) {
      continue;
    }

    let score = 0;
    if (techLow.startsWith(trimmed) || techNorm.startsWith(normQuery)) score += 100;
    else if (displayLow.startsWith(trimmed) || displayNorm.startsWith(normQuery)) score += 90;
    else if (
      techLow.includes(` ${trimmed}`) ||
      displayLow.includes(` ${trimmed}`) ||
      techNorm.includes(` ${normQuery}`) ||
      displayNorm.includes(` ${normQuery}`)
    ) {
      score += 60;
    } else if (techLow.includes(trimmed) || techNorm.includes(normQuery)) {
      score += 40;
    } else {
      score += 20;
    }

    // Prefer single-ingredient formulations when query has no '+'
    if (!trimmed.includes('+') && !item.technicalName.includes('+')) {
      score += 5;
    }

    // Prefer exact spelling match over variant match
    if (techLow.includes(trimmed) || displayLow.includes(trimmed)) {
      score += 3;
    }

    scored.push({ item, score: score - item.displayName.length * 0.01 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_RESULTS).map((entry) => entry.item);
}

export function TechnicalNameSearchInput({
  value,
  onChange,
  onSelect,
  placeholder,
  className = '',
}: TechnicalNameSearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const suggestions = useMemo(() => (open ? searchFormulations(value) : []), [open, value]);
  const showEmpty = open && value.trim().length >= 2 && suggestions.length === 0;

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const handleSelect = (item: CibrcFormulation) => {
    onSelect(item);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0 && activeIndex < suggestions.length) {
      event.preventDefault();
      handleSelect(suggestions[activeIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={(event) => {
          onChange(event.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        className={`${className} ${value ? 'pr-8' : ''}`}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && (suggestions.length > 0 || showEmpty)}
        aria-autocomplete="list"
      />
      {value && (
        <button
          type="button"
          aria-label="Clear technical name"
          onMouseDown={(event) => {
            event.preventDefault();
            onChange('');
            setActiveIndex(-1);
            inputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:hover:bg-slate-700 dark:hover:text-slate-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}

      {open && suggestions.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {suggestions.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li
                key={`${item.category}-${item.displayName}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => {
                  // Prevent input blur before selection fires
                  event.preventDefault();
                  handleSelect(item);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`cursor-pointer px-2.5 py-1.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold leading-snug">{item.displayName}</span>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {item.category}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {item.technicalName}
                  {item.activeIngredient ? ` · ${item.activeIngredient}` : ''}
                  {item.formulationType ? ` · ${item.formulationType}` : ''}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {showEmpty && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-500 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No registered match — keep typing to enter manually.
        </div>
      )}
    </div>
  );
}

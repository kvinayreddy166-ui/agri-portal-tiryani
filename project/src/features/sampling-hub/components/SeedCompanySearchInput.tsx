import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { OLMS_SEED_COMPANIES } from '../data/olmsSeedCompaniesData';

const MAX_RESULTS = 20;

type SeedCompanySearchInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
};

function searchSeedCompanies(query: string): string[] {
  const trimmed = query.trim().toLowerCase();
  if (trimmed.length < 2) return [];

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: { name: string; score: number }[] = [];

  for (const name of OLMS_SEED_COMPANIES) {
    const low = name.toLowerCase();
    if (!tokens.every((tok) => low.includes(tok))) {
      continue;
    }

    let score = 0;
    if (low.startsWith(trimmed)) score += 100;
    else if (low.includes(` ${trimmed}`)) score += 70;
    else score += 40;

    scored.push({ name, score: score - name.length * 0.01 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_RESULTS).map((entry) => entry.name);
}

export function SeedCompanySearchInput({
  label,
  value,
  onChange,
  placeholder = 'Search seed company or enter distributor / marketer details',
}: SeedCompanySearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const suggestions = useMemo(() => (open ? searchSeedCompanies(value) : []), [open, value]);
  const showEmpty = open && value.trim().length >= 2 && suggestions.length === 0;

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const handleSelect = (name: string) => {
    onChange(name);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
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

  const className =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20';

  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
        <span>{label}</span>
      </div>
      <div className="relative">
        <textarea
          ref={textareaRef}
          rows={2}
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
            aria-label="Clear source of supply"
            onMouseDown={(event) => {
              event.preventDefault();
              onChange('');
              setActiveIndex(-1);
              textareaRef.current?.focus();
            }}
            className="absolute right-2 top-2 rounded p-0.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/40 dark:hover:bg-slate-700 dark:hover:text-slate-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && suggestions.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {suggestions.map((name, idx) => {
            const isActive = idx === activeIndex;
            return (
              <li
                key={name}
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleSelect(name);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`cursor-pointer px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {name}
              </li>
            );
          })}
        </ul>
      )}
      {showEmpty && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-500 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No matching company — keep typing to enter manually.
        </div>
      )}
      <span className="mt-1.5 block text-[11px] font-medium leading-tight text-emerald-700/80 dark:text-emerald-400/90">
        Search by company name — edit freely to add address or distributor details.
      </span>
    </div>
  );
}

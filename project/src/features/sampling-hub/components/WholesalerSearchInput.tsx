import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { FERTILIZER_WHOLESALERS, type FertilizerWholesaler } from '../data/fertilizerWholesalersData';
import { normalizeDistrictName } from '../../../shared/data/telanganaDistrictMandalData';

const MAX_RESULTS = 25;

const EXTRA_DISTRICT_ALIASES: Record<string, string> = {
  bhadradri: 'Bhadradri Kothagudem',
  jagitial: 'Jagtial',
  jangoan: 'Jangaon',
  jayashankar: 'Jayashankar Bhupalpally',
  jogulamba: 'Jogulamba Gadwal',
  komarambheemasifabad: 'Kumurambheem Asifabad',
  mahbubnagar: 'Mahabubnagar',
  medchal: 'Medchal–Malkajgiri',
  rajanna: 'Rajanna Sircilla',
  rangareddy: 'Ranga Reddy',
  yadadri: 'Yadadri Bhuvanagiri',
};

export function resolveWholesalerDistrict(district: string | null | undefined): string {
  const trimmed = (district || '').trim();
  if (!trimmed) return '';
  const squashed = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (EXTRA_DISTRICT_ALIASES[squashed]) {
    return EXTRA_DISTRICT_ALIASES[squashed];
  }
  return normalizeDistrictName(trimmed);
}

export function getWholesalersForScope(
  isAdmin: boolean,
  officerDistrict?: string | null
): FertilizerWholesaler[] {
  if (isAdmin) return FERTILIZER_WHOLESALERS;
  const canonical = resolveWholesalerDistrict(officerDistrict);
  if (!canonical) return FERTILIZER_WHOLESALERS;
  return FERTILIZER_WHOLESALERS.filter((item) => item.district === canonical);
}

export function searchWholesalers(
  query: string,
  pool: FertilizerWholesaler[]
): FertilizerWholesaler[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return pool.slice(0, MAX_RESULTS);

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: { item: FertilizerWholesaler; score: number }[] = [];

  for (const item of pool) {
    const nameLow = item.wsName.toLowerCase();
    const idLow = item.id.toLowerCase();
    const licLow = item.licenseNo.toLowerCase();

    if (
      !tokens.every(
        (tok) => nameLow.includes(tok) || idLow.includes(tok) || licLow.includes(tok)
      )
    ) {
      continue;
    }

    let score = 0;
    if (idLow === trimmed) score += 200;
    else if (idLow.startsWith(trimmed)) score += 120;
    else if (nameLow.startsWith(trimmed)) score += 100;
    else if (nameLow.includes(` ${trimmed}`)) score += 60;
    else if (nameLow.includes(trimmed)) score += 40;
    else score += 20;

    scored.push({ item, score: score - item.wsName.length * 0.01 });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, MAX_RESULTS).map((entry) => entry.item);
}

type WholesalerSearchInputProps = {
  value: string;
  onChange: (value: string) => void;
  isAdmin?: boolean;
  officerDistrict?: string | null;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

export function WholesalerSearchInput({
  value,
  onChange,
  isAdmin = false,
  officerDistrict,
  placeholder,
  className = '',
  disabled = false,
}: WholesalerSearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const scopedPool = useMemo(
    () => getWholesalersForScope(isAdmin, officerDistrict),
    [isAdmin, officerDistrict]
  );

  const suggestions = useMemo(
    () => (open ? searchWholesalers(value, scopedPool) : []),
    [open, value, scopedPool]
  );

  const showEmpty = open && value.trim().length >= 1 && suggestions.length === 0;
  const showDistrictBadge = isAdmin || !resolveWholesalerDistrict(officerDistrict);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const handleSelect = (item: FertilizerWholesaler) => {
    // Show dealer name + ID in search dropdown, but fill ONLY the dealer name.
    onChange(item.wsName);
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
        disabled={disabled}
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
      {value && !disabled && (
        <button
          type="button"
          aria-label="Clear wholesaler/source"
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
                key={`${item.district}-${item.id}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => {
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
                  <span className="font-bold leading-snug">{item.wsName}</span>
                  <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {item.id}
                  </span>
                </div>
                {showDistrictBadge && (
                  <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {item.district}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {showEmpty && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-500 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No matching wholesaler — keep typing to enter manually.
        </div>
      )}
    </div>
  );
}

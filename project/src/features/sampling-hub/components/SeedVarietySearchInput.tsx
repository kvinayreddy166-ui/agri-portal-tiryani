import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { OLMS_NOTIFIED_VARIETIES } from '../data/olmsNotifiedVarietiesData';

const MAX_RESULTS = 25;

type VarietySuggestion = {
  name: string;
  source: 'Notified' | 'Private';
  context: string;
};

type SeedVarietySearchInputProps = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  crop?: string;
  company?: string;
  placeholder?: string;
};

let cachedPrivateVarieties: Record<string, string[]> | null = null;
let privateLoadPromise: Promise<Record<string, string[]>> | null = null;

function loadPrivateVarieties(): Promise<Record<string, string[]>> {
  if (cachedPrivateVarieties) return Promise.resolve(cachedPrivateVarieties);
  if (!privateLoadPromise) {
    privateLoadPromise = import('../data/olmsPrivateVarietiesData').then((mod) => {
      cachedPrivateVarieties = mod.OLMS_PRIVATE_VARIETIES;
      return cachedPrivateVarieties;
    });
  }
  return privateLoadPromise;
}

function normText(input: string): string {
  return (input || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function matchNotifiedCropKeys(crop: string): string[] {
  const cNorm = normText(crop);
  if (!cNorm) return [];
  const allKeys = Object.keys(OLMS_NOTIFIED_VARIETIES);
  const aliases = new Set([cNorm]);
  if (cNorm === 'redgram' || cNorm === 'red gram' || cNorm === 'pigeonpea') {
    aliases.add('redgram');
    aliases.add('red gram');
    aliases.add('tur');
  } else if (cNorm === 'greengram' || cNorm === 'green gram' || cNorm === 'moong') {
    aliases.add('greengram');
    aliases.add('green gram');
  } else if (cNorm === 'blackgram' || cNorm === 'black gram' || cNorm === 'urad') {
    aliases.add('blackgram');
    aliases.add('black gram');
  } else if (cNorm === 'bengalgram' || cNorm === 'bengal gram' || cNorm === 'chickpea') {
    aliases.add('bengalgram');
    aliases.add('bengal gram');
  } else if (cNorm === 'groundnut' || cNorm === 'ground nut') {
    aliases.add('groundnut');
    aliases.add('ground nut');
  } else if (cNorm === 'rice') {
    aliases.add('paddy');
  } else if (cNorm === 'sorghum') {
    aliases.add('jowar');
  } else if (cNorm === 'pearl millet' || cNorm === 'bajra') {
    aliases.add('bajra');
  }

  return allKeys.filter((k) => {
    const kn = normText(k);
    return aliases.has(kn) || [...aliases].some((a) => kn.includes(a) || a.includes(kn));
  });
}

function matchPrivateCompanyKeys(company: string, privateMap: Record<string, string[]>): string[] {
  const compNorm = normText(company);
  if (compNorm.length < 3) return [];
  const compLine = compNorm.split(' ').slice(0, 6).join(' ');
  const exact = Object.keys(privateMap).filter((k) => normText(k) === compNorm);
  if (exact.length > 0) return exact;

  // Fallback: match when sourceOfSupply includes company name (e.g. user appended address)
  const partial = Object.keys(privateMap).filter((k) => {
    const kn = normText(k);
    return kn.length >= 4 && (compNorm.includes(kn) || kn.startsWith(compLine));
  });
  return partial.slice(0, 5);
}

export function SeedVarietySearchInput({
  label,
  value,
  onChange,
  crop = '',
  company = '',
  placeholder = 'Type variety name',
}: SeedVarietySearchInputProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [privateMap, setPrivateMap] = useState<Record<string, string[]> | null>(cachedPrivateVarieties);
  const [loadingPrivate, setLoadingPrivate] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (activeIndex < 0 || !listRef.current) return;
    const el = listRef.current.children[activeIndex] as HTMLElement | undefined;
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  useEffect(() => {
    if (!open || privateMap) return;
    let active = true;
    setLoadingPrivate(true);
    loadPrivateVarieties()
      .then((data) => {
        if (active) setPrivateMap(data);
      })
      .finally(() => {
        if (active) setLoadingPrivate(false);
      });
    return () => {
      active = false;
    };
  }, [open, privateMap]);

  const suggestions = useMemo<VarietySuggestion[]>(() => {
    if (!open) return [];
    const q = value.trim().toLowerCase();
    const hasFilterScope = Boolean(crop.trim() || company.trim().length >= 3);
    if (q.length < 2 && !hasFilterScope) return [];

    const scored: (VarietySuggestion & { score: number })[] = [];
    const seen = new Set<string>();

    // 1. Notified varieties (scoped by crop if selected, otherwise all when q >= 2)
    const cropKeys = crop.trim() ? matchNotifiedCropKeys(crop) : Object.keys(OLMS_NOTIFIED_VARIETIES);
    const shouldIncludeNotified = q.length >= 2 || crop.trim().length > 0;
    if (shouldIncludeNotified) {
      for (const ck of cropKeys) {
        const list = OLMS_NOTIFIED_VARIETIES[ck] || [];
        for (const v of list) {
          const vl = v.toLowerCase();
          if (q && !vl.includes(q)) continue;
          const dedup = `n:${vl}`;
          if (seen.has(dedup)) continue;
          seen.add(dedup);
          let score = 60;
          if (q && vl.startsWith(q)) score += 50;
          else if (q) score += 20;
          scored.push({
            name: v,
            source: 'Notified',
            context: ck.toUpperCase(),
            score: score - v.length * 0.01,
          });
        }
      }
    }

    // 2. Private varieties (scoped by Source of Supply company if matched, else global when q >= 2)
    if (privateMap) {
      const compKeys = company.trim().length >= 3 ? matchPrivateCompanyKeys(company, privateMap) : [];
      if (compKeys.length > 0) {
        for (const mk of compKeys) {
          const list = privateMap[mk] || [];
          for (const v of list) {
            const vl = v.toLowerCase();
            if (q && !vl.includes(q)) continue;
            const dedup = `p:${vl}`;
            if (seen.has(dedup)) continue;
            seen.add(dedup);
            let score = 70; // prioritize selected company's varieties
            if (q && vl.startsWith(q)) score += 50;
            else if (q) score += 20;
            scored.push({
              name: v,
              source: 'Private',
              context: mk.replace(/\b\w/g, (c) => c.toUpperCase()),
              score: score - v.length * 0.01,
            });
            if (scored.length > 400) break;
          }
          if (scored.length > 400) break;
        }
      } else if (q.length >= 2) {
        // Global private search when no company is selected/matched
        let added = 0;
        for (const mk of Object.keys(privateMap)) {
          const list = privateMap[mk];
          for (const v of list) {
            const vl = v.toLowerCase();
            if (!vl.includes(q)) continue;
            const dedup = `p:${vl}`;
            if (seen.has(dedup)) continue;
            seen.add(dedup);
            const score = (vl.startsWith(q) ? 55 : 25) - v.length * 0.01;
            scored.push({
              name: v,
              source: 'Private',
              context: mk.replace(/\b\w/g, (c) => c.toUpperCase()),
              score,
            });
            added++;
            if (added >= 120) break;
          }
          if (added >= 120) break;
        }
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, MAX_RESULTS).map(({ name, source, context }) => ({ name, source, context }));
  }, [open, value, crop, company, privateMap]);

  const handleSelect = (name: string) => {
    onChange(name);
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
      handleSelect(suggestions[activeIndex].name);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const className =
    'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20';

  const showEmpty = open && !loadingPrivate && value.trim().length >= 2 && suggestions.length === 0;

  return (
    <div className="relative">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
        <span>{label}</span>
        {loadingPrivate && open && (
          <span className="text-[11px] font-medium normal-case text-slate-400">Loading private…</span>
        )}
      </div>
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
            aria-label="Clear variety"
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
      </div>

      {open && suggestions.length > 0 && (
        <ul
          ref={listRef}
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {suggestions.map((item, idx) => {
            const isActive = idx === activeIndex;
            const isNotified = item.source === 'Notified';
            return (
              <li
                key={`${item.source}-${item.name}-${item.context}`}
                role="option"
                aria-selected={isActive}
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleSelect(item.name);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`cursor-pointer px-2.5 py-1.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold leading-snug">{item.name}</span>
                  <span
                    className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                      isNotified
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                        : 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300'
                    }`}
                  >
                    {item.source}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {item.context}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {showEmpty && (
        <div className="absolute left-0 right-0 z-50 mt-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-slate-500 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
          No matching variety — keep typing to enter manually.
        </div>
      )}
    </div>
  );
}

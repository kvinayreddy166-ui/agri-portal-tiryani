import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronDown, Hash } from 'lucide-react';
import type { SampleTarget } from '../../../shared/hooks/useSampleTargets';
import { FINANCIAL_YEARS, currentFinancialYear } from '../../../shared/utils/financialYear';

interface SampleTargetSelectProps {
  targets: SampleTarget[];
  onPick: (codeNumber: string) => void;
  label?: string;
  className?: string;
}

/**
 * Quick-pick dropdown bar for officer-entered sample target codes.
 * Clicking the field opens a popover with the Financial Year selector inside
 * so the closed bar stays compact across Seed, Fertilizer, and Pesticide forms.
 */
export function SampleTargetSelect({
  targets,
  onPick,
  label = 'Select sample code',
  className = '',
}: SampleTargetSelectProps) {
  const [open, setOpen] = useState(false);
  const [financialYear, setFinancialYear] = useState(currentFinancialYear());
  const containerRef = useRef<HTMLDivElement>(null);

  const codes = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const target of targets) {
      if (target.financial_year !== financialYear) continue;
      const code = target.code_number.trim();
      if (!code || seen.has(code)) continue;
      seen.add(code);
      list.push(code);
    }
    return list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [targets, financialYear]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  if (targets.length === 0) return null;

  return (
    <div
      ref={containerRef}
      className={`rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20 ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
          {label}
        </span>
        <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-emerald-800 ring-1 ring-emerald-200/70 dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-800/60">
          {`${codes.length} ${codes.length === 1 ? 'code' : 'codes'}`}
        </span>
      </div>

      <div className="relative" data-validate-skip>
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((prev) => !prev)}
          className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-emerald-600/50 bg-white px-3 text-left text-xs font-semibold text-slate-800 outline-none transition hover:border-emerald-600 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-emerald-600/50 dark:bg-slate-900 dark:text-slate-100"
        >
          <span className="flex min-w-0 items-center gap-2 truncate">
            <Hash className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span className="truncate">
              {codes.length > 0
                ? `Choose from ${codes.length} allocated code${codes.length === 1 ? '' : 's'}…`
                : 'No codes allocated for this FY'}
            </span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-emerald-700 transition-transform dark:text-emerald-400 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {open && (
          <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-2.5 py-2 dark:border-slate-800 dark:bg-slate-800/60">
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Calendar className="h-3 w-3" />
                Financial Year
              </span>
              <select
                aria-label="Target financial year"
                value={financialYear}
                onChange={(event) => setFinancialYear(event.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {FINANCIAL_YEARS.map((year) => (
                  <option key={year} value={year}>
                    FY {year}
                  </option>
                ))}
              </select>
            </div>

            {codes.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                No codes allocated for FY {financialYear}.
              </p>
            ) : (
              <ul role="listbox" className="max-h-56 overflow-y-auto py-1">
                {codes.map((code) => (
                  <li key={code} role="option" aria-selected={false}>
                    <button
                      type="button"
                      onClick={() => {
                        onPick(code);
                        setOpen(false);
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 text-left font-mono text-xs font-bold text-slate-800 transition hover:bg-emerald-50 hover:text-emerald-900 dark:text-slate-100 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-200"
                    >
                      <Hash className="h-3 w-3 shrink-0 text-emerald-600/70 dark:text-emerald-400/70" />
                      {code}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

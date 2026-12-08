import React, { useMemo, useState } from 'react';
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
 * Quick-pick dropdown bar for officer-entered sample target codes, scoped by
 * financial year. The underlying form field stays freely editable — choosing a
 * code fills it in immediately.
 */
export function SampleTargetSelect({
  targets,
  onPick,
  label = 'Select sample code',
  className = '',
}: SampleTargetSelectProps) {
  const [financialYear, setFinancialYear] = useState(currentFinancialYear());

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

  if (targets.length === 0) return null;

  return (
    <div
      className={`rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/20 ${className}`}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900 dark:text-emerald-200">
          {label}
        </span>
        <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold tabular-nums text-emerald-800 ring-1 ring-emerald-200/70 dark:bg-slate-900 dark:text-emerald-300 dark:ring-emerald-800/60">
          {`${codes.length} ${codes.length === 1 ? 'code' : 'codes'} · FY ${financialYear}`}
        </span>
      </div>

      <div className="grid gap-2 sm:grid-cols-[150px_1fr]">
        <label className="block">
          <span className="sr-only">Financial Year</span>
          <span className="relative block">
            <Calendar className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <select
              aria-label="Target financial year"
              value={financialYear}
              onChange={(event) => setFinancialYear(event.target.value)}
              className="h-10 w-full appearance-none rounded-lg border border-slate-200 bg-white pl-8 pr-7 text-xs font-bold text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {FINANCIAL_YEARS.map((year) => (
                <option key={year} value={year}>
                  FY {year}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          </span>
        </label>

        <label className="block" data-validate-skip>
          <span className="sr-only">{label}</span>
          <span className="relative block">
            <Hash className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-700 dark:text-emerald-400" />
            <select
              aria-label={label}
              value=""
              onChange={(event) => {
                if (event.target.value) onPick(event.target.value);
              }}
              className="h-10 w-full appearance-none rounded-lg border border-emerald-600/50 bg-white py-2 pl-8 pr-8 font-mono text-xs font-bold text-slate-900 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-emerald-600/50 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="" className="font-sans font-normal">
                {codes.length > 0
                  ? `Choose from ${codes.length} allocated code${codes.length === 1 ? '' : 's'}…`
                  : 'No codes allocated for this FY'}
              </option>
              {codes.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-emerald-700 dark:text-emerald-400" />
          </span>
        </label>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { Link2, CheckCircle2, RefreshCw, ChevronDown, X } from 'lucide-react';
import type { StatutoryCommodity } from '../../auth/types/officerAuth';
import {
  extractInspectionPrefill,
  extractOrderPrefill,
  extractSamplePrefill,
  fetchChainingData,
  type ChainedPrefillData,
  type ChainedSourceKind,
} from '../services/crossFormChainingService';
import type { EnforcementData } from '../services/enforcementTrackerService';

interface ChainedRecordPickerProps {
  commodity?: StatutoryCommodity;
  allowedSources: ChainedSourceKind[];
  onPick: (prefill: ChainedPrefillData) => void;
  label?: string;
}

export function ChainedRecordPicker({
  commodity,
  allowedSources,
  onPick,
  label = 'Autofill from Sample / Order / Inspection',
}: ChainedRecordPickerProps) {
  const [expanded, setExpanded] = useState(false);
  const [data, setData] = useState<EnforcementData | null>(null);
  const [loading, setLoading] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [selectedKey, setSelectedKey] = useState('');
  const [appliedLabel, setAppliedLabel] = useState<string | null>(null);

  const load = async (force = false) => {
    setLoading(true);
    try {
      const res = await fetchChainingData(force);
      setData(res);
    } catch {
      // non-fatal offline fallback
    } finally {
      setLoading(false);
      setHasLoaded(true);
    }
  };

  const handleToggle = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && !hasLoaded && !loading) {
      void load(false);
    }
  };

  const options = useMemo(() => {
    if (!data) return [];
    const items: Array<{ key: string; group: string; display: string; prefill: ChainedPrefillData }> = [];

    if (allowedSources.includes('sample')) {
      const samples = data.samples
        .filter((s) => !commodity || s.commodity === commodity)
        .sort((a, b) => String(b.date_of_sampling || '').localeCompare(String(a.date_of_sampling || '')));

      for (const s of samples.slice(0, 40)) {
        const prefill = extractSamplePrefill(s);
        const prod = prefill.products[0]?.productName || prefill.products[0]?.grade || '';
        const statusTag = s.lab_status === 'TEST_FAILED' ? ' [FAILED]' : '';
        items.push({
          key: `sample:${s.id}`,
          group: 'Sample Records',
          display: `${s.sample_code || 'Sample'} • ${s.firm_name || 'Dealer'}${prod ? ` • ${prod}` : ''} (${s.date_of_sampling || ''})${statusTag}`,
          prefill,
        });
      }
    }

    if (allowedSources.includes('stop_sale')) {
      const orders = data.orders
        .filter((o) => o.order_type === 'stop_sale' && (!commodity || o.commodity === commodity))
        .sort((a, b) => String(b.order_date || '').localeCompare(String(a.order_date || '')));

      for (const o of orders.slice(0, 40)) {
        const prefill = extractOrderPrefill(o);
        const prod = prefill.products[0]?.productName || prefill.products[0]?.grade || '';
        items.push({
          key: `stop_sale:${o.id}`,
          group: 'Stop Sale Orders',
          display: `${o.order_number || 'Stop Sale'} • ${o.firm_name || 'Dealer'}${prod ? ` • ${prod}` : ''} (${o.order_date || ''})`,
          prefill,
        });
      }
    }

    if (allowedSources.includes('inspection')) {
      const inspections = data.inspections
        .filter((i) => !commodity || i.inspection_type === commodity)
        .sort((a, b) => String(b.inspection_date || '').localeCompare(String(a.inspection_date || '')));

      for (const insp of inspections.slice(0, 30)) {
        const prefill = extractInspectionPrefill(insp);
        items.push({
          key: `inspection:${insp.id}`,
          group: 'Dealer Inspections',
          display: `${insp.firm_name || 'Dealer'} • ${insp.inspection_date || ''}${insp.license_number ? ` • Lic: ${insp.license_number}` : ''}`,
          prefill,
        });
      }
    }

    return items;
  }, [allowedSources, commodity, data]);

  const handleSelect = (key: string) => {
    setSelectedKey(key);
    const match = options.find((item) => item.key === key);
    if (!match) return;
    onPick(match.prefill);
    setAppliedLabel(match.prefill.sourceLabel);
    setExpanded(false);
  };

  return (
    <div className="col-span-full">
      {!expanded ? (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700/80 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1.5 text-xs font-bold text-indigo-700 hover:border-indigo-400 hover:bg-indigo-100/80 dark:text-indigo-300 dark:hover:border-indigo-600 dark:hover:bg-indigo-900/50 transition-colors"
          >
            <Link2 className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>{label}</span>
            <span className="text-[10px] font-semibold text-indigo-500 dark:text-indigo-400/90">(optional)</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
          </button>
          {appliedLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" />
              Autofilled from {appliedLabel}
            </span>
          )}
        </div>
      ) : (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-800 dark:text-indigo-300">
              <Link2 className="h-3.5 w-3.5" />
              {label}
              <span className="text-[10px] font-semibold text-indigo-500/80 dark:text-indigo-400/80">(optional)</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={loading}
                title="Refresh linked records"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-indigo-700 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-900/40 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Hide optional autofill"
                aria-label="Hide optional autofill"
                className="inline-flex items-center rounded-md p-0.5 text-indigo-600 hover:bg-indigo-100 dark:text-indigo-300 dark:hover:bg-indigo-900/40"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <select
            value={selectedKey}
            onChange={(e) => handleSelect(e.target.value)}
            disabled={loading}
            className="w-full rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          >
            <option value="">
              {loading
                ? 'Loading saved samples, stop sales & inspections...'
                : options.length === 0
                  ? 'No previous records found — use Dealer Directory below.'
                  : `Select a previous record to autofill (${options.length} available)...`}
            </option>
            {(['sample', 'stop_sale', 'inspection'] as ChainedSourceKind[]).map((kind) => {
              const groupTitle =
                kind === 'sample'
                  ? 'Sample Records'
                  : kind === 'stop_sale'
                    ? 'Stop Sale Orders'
                    : 'Dealer Inspections';
              const groupItems = options.filter((o) => o.group === groupTitle);
              if (groupItems.length === 0) return null;
              return (
                <optgroup key={kind} label={groupTitle}>
                  {groupItems.map((item) => (
                    <option key={item.key} value={item.key}>
                      {item.display}
                    </option>
                  ))}
                </optgroup>
              );
            })}
          </select>
        </div>
      )}
    </div>
  );
}

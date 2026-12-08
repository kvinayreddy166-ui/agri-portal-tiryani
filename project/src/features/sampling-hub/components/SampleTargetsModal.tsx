import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bug,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  FlaskConical,
  Hash,
  Loader2,
  Plus,
  Search,
  Sprout,
  Trash2,
  X,
} from 'lucide-react';
import { supabase } from '../../../shared/lib/supabase';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { FINANCIAL_YEARS, currentFinancialYear, financialYearRange } from '../../../shared/utils/financialYear';
import { useSampleTargets, type SampleCommodity, type SampleTarget } from '../../../shared/hooks/useSampleTargets';

const COMMODITIES: {
  id: SampleCommodity;
  label: string;
  telugu: string;
  icon: typeof FlaskConical;
  activeClass: string;
}[] = [
  {
    id: 'fertilizer',
    label: 'Fertilizer',
    telugu: 'ఎరువులు',
    icon: FlaskConical,
    activeClass: 'bg-emerald-800 text-white shadow-xs dark:bg-emerald-700',
  },
  {
    id: 'seed',
    label: 'Seed',
    telugu: 'విత్తనాలు',
    icon: Sprout,
    activeClass: 'bg-emerald-800 text-white shadow-xs dark:bg-emerald-700',
  },
  {
    id: 'pesticide',
    label: 'Pesticide',
    telugu: 'పురుగుమందులు',
    icon: Bug,
    activeClass: 'bg-emerald-800 text-white shadow-xs dark:bg-emerald-700',
  },
];

type CodeStatusFilter = 'all' | 'available' | 'drawn';

export function parseTargetCodeInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .split(/[\n,;]+/)
        .map((code) => code.trim())
        .filter(Boolean)
    )
  );
}

export function SampleTargetsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useLanguage();
  const { user, officerProfile } = useAuth();
  const [financialYear, setFinancialYear] = useState(currentFinancialYear());
  const [commodity, setCommodity] = useState<SampleCommodity>('fertilizer');
  const [codeInput, setCodeInput] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<CodeStatusFilter>('all');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const { targets, loading, refresh } = useSampleTargets();
  const [drawnSamples, setDrawnSamples] = useState<{ commodity: string; sample_code: string; date_of_sampling: string }[]>([]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const officerId = officerProfile?.id || user?.id;
    if (!open || !officerId) {
      setDrawnSamples([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error: fetchErr } = await supabase
        .from('officer_samples')
        .select('commodity, sample_code, date_of_sampling')
        .eq('officer_id', officerId)
        .order('date_of_sampling', { ascending: false })
        .limit(10000);
      if (!cancelled && !fetchErr) {
        setDrawnSamples((data || []) as typeof drawnSamples);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, officerProfile?.id, user?.id]);

  const countsByCommodity = useMemo(() => {
    const counts: Record<SampleCommodity, number> = { fertilizer: 0, seed: 0, pesticide: 0 };
    for (const target of targets) {
      if (target.financial_year === financialYear && counts[target.commodity] !== undefined) {
        counts[target.commodity] += 1;
      }
    }
    return counts;
  }, [targets, financialYear]);

  const visible = useMemo(
    () =>
      targets
        .filter((target) => target.financial_year === financialYear && target.commodity === commodity)
        .sort((a, b) => a.code_number.localeCompare(b.code_number, undefined, { numeric: true })),
    [targets, financialYear, commodity]
  );

  const drawnMap = useMemo(() => {
    const fyRange = financialYearRange(financialYear);
    const map = new Map<string, string>();
    for (const sample of drawnSamples) {
      if (sample.commodity !== commodity) continue;
      if (sample.date_of_sampling < fyRange.start || sample.date_of_sampling > fyRange.end) continue;
      const code = String(sample.sample_code || '').trim();
      if (code && !map.has(code)) map.set(code, sample.date_of_sampling);
    }
    return map;
  }, [drawnSamples, commodity, financialYear]);

  const existingCodeSet = useMemo(
    () => new Set(visible.map((item) => item.code_number.trim().toLowerCase())),
    [visible]
  );

  const parsedInput = useMemo(() => {
    const unique = parseTargetCodeInput(codeInput);
    const fresh = unique.filter((code) => !existingCodeSet.has(code.toLowerCase()));
    return {
      total: unique.length,
      fresh,
      duplicates: unique.length - fresh.length,
    };
  }, [codeInput, existingCodeSet]);

  const drawnCount = visible.filter((target) => drawnMap.has(target.code_number.trim())).length;
  const remainingCount = Math.max(visible.length - drawnCount, 0);
  const progressPct = visible.length > 0 ? Math.round((drawnCount / visible.length) * 100) : 0;

  const filteredList = useMemo(() => {
    const q = searchCode.trim().toLowerCase();
    return visible.filter((target) => {
      const isDrawn = drawnMap.has(target.code_number.trim());
      if (statusFilter === 'drawn' && !isDrawn) return false;
      if (statusFilter === 'available' && isDrawn) return false;
      if (q && !target.code_number.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [visible, drawnMap, statusFilter, searchCode]);

  if (!open) return null;

  const addCodes = async () => {
    if (parsedInput.total === 0) {
      setError(t('Enter at least one code number.', 'కోడ్ నంబర్ నమోదు చేయండి.'));
      return;
    }
    if (parsedInput.fresh.length === 0) {
      setError(
        t(
          'All entered codes already exist for this financial year and commodity.',
          'నమోదు చేసిన కోడ్‌లన్నీ ఈ ఆర్థిక సంవత్సరం మరియు వస్తువు కోసం ఇప్పటికే ఉన్నాయి.'
        )
      );
      return;
    }
    setSaving(true);
    setError('');
    try {
      const rows = parsedInput.fresh.map((code_number) => ({
        code_number,
        financial_year: financialYear,
        commodity,
        created_by: user?.id ?? null,
        created_by_name:
          officerProfile?.full_name ||
          (user?.user_metadata?.full_name as string | undefined) ||
          user?.email ||
          null,
      }));
      const { error: insertError } = await supabase.from('sample_targets').insert(rows);
      if (insertError) throw insertError;
      setCodeInput('');
      await refresh();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to add sample codes.';
      setError(
        message.includes('duplicate') || message.includes('unique') || message.includes('23505')
          ? t('Some codes already exist for this FY and commodity.', 'కొన్ని కోడ్‌లు ఈ ఆర్థిక సంవత్సరం మరియు వస్తువు కోసం ఇప్పటికే ఉన్నాయి.')
          : message
      );
    } finally {
      setSaving(false);
    }
  };

  const removeCode = async (target: SampleTarget) => {
    setDeletingId(target.id);
    setError('');
    try {
      const { error: deleteError } = await supabase.from('sample_targets').delete().eq('id', target.id);
      if (deleteError) {
        setError(deleteError.message);
        return;
      }
      await refresh();
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyCode = async (target: SampleTarget) => {
    try {
      await navigator.clipboard.writeText(target.code_number);
      setCopiedId(target.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === target.id ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard permission errors in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sample-targets-modal-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 bg-slate-50/70 px-5 py-4 dark:border-slate-800 dark:bg-slate-900/90">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-800 text-amber-300 shadow-xs ring-1 ring-emerald-950/20 dark:bg-emerald-700">
              <Hash className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="sample-targets-modal-title"
                className="text-lg font-black tracking-tight text-slate-950 dark:text-white font-[var(--font-heading)]"
              >
                {t('Sample Code Targets', 'నమూనా కోడ్ లక్ష్యాలు')}
              </h3>
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {t(
                  'Allocate code numbers per financial year and commodity for instant use in sampling forms.',
                  'సాంప్లింగ్ ఫారాల్లో తక్షణ వినియోగం కోసం ఆర్థిక సంవత్సరం & వస్తువు వారీగా కోడ్‌లను కేటాయించండి.'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('Close', 'మూసివేయి')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* FY + Segmented Commodity Controls */}
          <div className="grid gap-3 sm:grid-cols-[175px_1fr]">
            <label className="block">
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('Financial Year', 'ఆర్థిక సంవత్సరం')}
              </span>
              <span className="relative block">
                <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <select
                  value={financialYear}
                  onChange={(event) => {
                    setFinancialYear(event.target.value);
                    setError('');
                  }}
                  className="h-10 w-full appearance-none rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm font-bold text-slate-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  {FINANCIAL_YEARS.map((year) => (
                    <option key={year} value={year}>
                      FY {year}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              </span>
            </label>

            <div>
              <span className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('Commodity', 'వస్తువు')}
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-700 dark:bg-slate-800/80">
                {COMMODITIES.map((item) => {
                  const Icon = item.icon;
                  const active = commodity === item.id;
                  const count = countsByCommodity[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCommodity(item.id);
                        setError('');
                      }}
                      className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-extrabold transition ${
                        active
                          ? item.activeClass
                          : 'text-slate-600 hover:bg-white/60 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700/60'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{t(item.label, item.telugu)}</span>
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Progress & Allocation Summary Strip */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
            <div className="grid grid-cols-3 gap-2 text-center sm:text-left">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('Allocated', 'కేటాయించినవి')}
                </div>
                <div className="mt-0.5 text-lg font-black tabular-nums text-slate-950 dark:text-white">
                  {visible.length}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  {t('Drawn', 'తీయబడినవి')}
                </div>
                <div className="mt-0.5 text-lg font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                  {drawnCount}
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('Remaining', 'మిగిలినవి')}
                </div>
                <div className="mt-0.5 text-lg font-black tabular-nums text-slate-800 dark:text-slate-200">
                  {remainingCount}
                  <span className="ml-1.5 text-xs font-bold text-slate-400">({progressPct}%)</span>
                </div>
              </div>
            </div>
            <div
              className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full rounded-full bg-emerald-700 transition-all duration-500 dark:bg-emerald-500"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Code Composer */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="sample-target-code-input"
                className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300"
              >
                {t('Add Target Code Numbers', 'లక్ష్య కోడ్ నంబర్లను చేర్చండి')}
              </label>
              {parsedInput.total > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {parsedInput.fresh.length} {t('new', 'కొత్తవి')}
                  {parsedInput.duplicates > 0 && (
                    <span className="text-amber-700 dark:text-amber-300">
                      · {parsedInput.duplicates} {t('duplicate', 'నకిలీ')}
                    </span>
                  )}
                </span>
              )}
            </div>
            <textarea
              id="sample-target-code-input"
              value={codeInput}
              onChange={(event) => {
                setCodeInput(event.target.value);
                if (error) setError('');
              }}
              rows={2}
              placeholder={t(
                'Enter one or more codes (line break, comma, or semicolon separated) — e.g. 4284/2026-27, 4285/2026-27',
                'ఒకటి లేదా అంతకంటే ఎక్కువ కోడ్‌లు నమోదు చేయండి (లైన్ లేదా కామాతో) — ఉదా: 4284/2026-27'
              )}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 placeholder:font-sans placeholder:text-slate-400 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
                {t('Duplicates are filtered automatically.', 'నకిలీ కోడ్‌లు ఆటోమేటిక్‌గా ఫిల్టర్ చేయబడతాయి.')}
              </p>
              <button
                type="button"
                onClick={addCodes}
                disabled={saving}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-800 px-4 text-xs font-extrabold text-white shadow-xs transition hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                <span>
                  {parsedInput.fresh.length > 0
                    ? `${t('Add', 'చేర్చండి')} (${parsedInput.fresh.length})`
                    : t('Add Codes', 'కోడ్‌లు చేర్చండి')}
                </span>
              </button>
            </div>
            {error && (
              <div
                role="alert"
                className="mt-2 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          {/* Code Registry List */}
          <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/90 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="relative min-w-[160px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchCode}
                  onChange={(event) => setSearchCode(event.target.value)}
                  placeholder={t('Filter codes…', 'కోడ్ వెతకండి…')}
                  aria-label={t('Filter target codes', 'లక్ష్య కోడ్‌లను ఫిల్టర్ చేయండి')}
                  className="h-8 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                {(
                  [
                    { id: 'all', label: t('All', 'అన్నీ'), count: visible.length },
                    { id: 'available', label: t('Available', 'అందుబాటు'), count: remainingCount },
                    { id: 'drawn', label: t('Drawn', 'తీయబడిన'), count: drawnCount },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusFilter(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-bold tabular-nums transition ${
                      statusFilter === tab.id
                        ? 'bg-emerald-800 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-60 overflow-y-auto bg-white dark:bg-slate-900">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs font-semibold text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-700" />
                  <span>{t('Loading target codes…', 'లక్ష్య కోడ్‌లు లోడ్ అవుతున్నాయి…')}</span>
                </div>
              ) : filteredList.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-9 text-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                    <Hash className="h-5 w-5" />
                  </div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {visible.length === 0
                      ? t(
                          'No codes allocated for this FY and commodity yet.',
                          'ఈ ఆర్థిక సంవత్సరం మరియు వస్తువు కోసం ఇంకా కోడ్‌లు జోడించలేదు.'
                        )
                      : t('No codes match the current filter.', 'ప్రస్తుత ఫిల్టర్‌కు సరిపోలే కోడ్‌లు లేవు.')}
                  </p>
                  {visible.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchCode('');
                        setStatusFilter('all');
                      }}
                      className="text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                    >
                      {t('Reset filter', 'ఫిల్టర్ రీసెట్ చేయండి')}
                    </button>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredList.map((target) => {
                    const drawnDate = drawnMap.get(target.code_number.trim());
                    const isCopied = copiedId === target.id;
                    const isDeletingThis = deletingId === target.id;
                    return (
                      <li
                        key={target.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 transition-colors hover:bg-emerald-50/40 dark:hover:bg-slate-800/50"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="truncate font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-slate-100">
                            {target.code_number}
                          </span>
                          {drawnDate ? (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800 ring-1 ring-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60">
                              <CheckCircle2 className="h-3 w-3" />
                              {t('Drawn', 'తీయబడింది')} · {drawnDate}
                            </span>
                          ) : (
                            <span className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 ring-1 ring-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800/60">
                              {t('Available', 'అందుబాటులో')}
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(target)}
                            aria-label={t(`Copy ${target.code_number}`, `${target.code_number} కాపీ చేయండి`)}
                            title={t('Copy code', 'కోడ్ కాపీ చేయండి')}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            {isCopied ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void removeCode(target)}
                            disabled={isDeletingThis}
                            aria-label={t(`Delete ${target.code_number}`, `${target.code_number} తొలగించండి`)}
                            title={t('Delete code', 'కోడ్ తొలగించండి')}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40"
                          >
                            {isDeletingThis ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

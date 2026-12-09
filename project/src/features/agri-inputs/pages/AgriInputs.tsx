import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Bug,
  ChevronDown,
  FlaskConical,
  Package,
  RotateCcw,
  Search,
  Sprout,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import {
  AGCI_INPUT_CATEGORIES,
  filterAgriInputs,
  formatMrp,
  groupByCompany,
  type AgriInputProduct,
} from '../lib/agriInputs';

let catalogPromise: Promise<AgriInputProduct[]> | null = null;
function loadCatalog(): Promise<AgriInputProduct[]> {
  if (!catalogPromise) {
    catalogPromise = import('../data/agriInputsCatalog.json').then(
      (m) => m.default as AgriInputProduct[]
    );
  }
  return catalogPromise;
}

const CATEGORY_META: Record<number, { icon: typeof Sprout; en: string; te: string; chip: string }> = {
  1: { icon: Sprout, en: 'Seeds', te: 'విత్తనాలు', chip: 'bg-lime-100 text-lime-800 dark:bg-lime-950/50 dark:text-lime-300' },
  2: { icon: FlaskConical, en: 'Fertilizers', te: 'ఎరువులు', chip: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' },
  3: { icon: Bug, en: 'Pesticides', te: 'పురుగుమందులు', chip: 'bg-rose-100 text-rose-800 dark:bg-rose-950/50 dark:text-rose-300' },
  4: { icon: Package, en: 'Other', te: 'ఇతర', chip: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
};

const MAX_RENDERED_PRODUCTS = 600;

export function AgriInputs() {
  const navigate = useNavigate();
  const { language, toggleLanguage, t } = useLanguage();
  const { user } = useAuth();

  const [products, setProducts] = useState<AgriInputProduct[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(0);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadCatalog()
      .then((data) => {
        if (active) setProducts(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const counts: Record<number, number> = { 0: products?.length ?? 0 };
    for (const cat of AGCI_INPUT_CATEGORIES) {
      if (cat.id === 0) continue;
      counts[cat.id] = products?.filter((p) => p.category === cat.id).length ?? 0;
    }
    return counts;
  }, [products]);

  const filtered = useMemo(
    () => (products ? filterAgriInputs(products, query, category) : []),
    [products, query, category]
  );

  const searching = query.trim() !== '';

  const companies = useMemo(() => {
    const groups = groupByCompany(filtered);
    if (!searching) return groups;
    return [...groups].sort(
      (a, b) => b.products.length - a.products.length || a.company.localeCompare(b.company)
    );
  }, [filtered, searching]);

  // Auto-expand every matching company while a search is active.
  useEffect(() => {
    if (!searching) return;
    setExpanded(new Set(companies.map((c) => c.company)));
  }, [searching, companies]);

  useEffect(() => {
    if (searching) return;
    setExpanded(new Set());
  }, [searching, category]);

  const toggleCompany = (company: string) => {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(company)) next.delete(company);
      else next.add(company);
      return next;
    });
  };

  const expandAll = () => setExpanded(new Set(companies.map((c) => c.company)));
  const collapseAll = () => setExpanded(new Set());

  const hasActiveFilters = searching || category !== 0;
  const resetFilters = () => {
    setQuery('');
    setCategory(0);
    setExpanded(new Set());
  };

  let renderedCount = 0;
  const visibleCompanies = companies.map((group) => {
    const isOpen = expanded.has(group.company);
    const visibleProducts = isOpen
      ? group.products.slice(0, Math.max(0, MAX_RENDERED_PRODUCTS - renderedCount))
      : [];
    renderedCount += visibleProducts.length;
    return {
      ...group,
      isOpen,
      visibleProducts,
      truncated: isOpen && visibleProducts.length < group.products.length,
    };
  });

  return (
    <div className="space-y-4 pb-10">
      <div className="mx-auto max-w-7xl px-4 pt-3 sm:px-6 lg:px-8">
        <ModulePageHeader
          title={t('Agri Inputs', 'వ్యవసాయ ఇన్పుట్‌లు')}
          subtitle={t(
            'Company-wise catalogue of agri inputs with pack size, GST and MRP.',
            'వ్యవసాయ ఇన్పుట్‌లు — ప్యాక్ సైజు, GST & MRP'
          )}
          icon={Sprout}
          onBack={!user ? () => navigate('/officer-toolkit') : undefined}
          actions={
            !user ? (
              <LanguageToggle language={language} onClick={toggleLanguage} accent="emerald" />
            ) : undefined
          }
        />
        {/* Search + category filters */}
        <section className="filter-panel space-y-3.5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t(
                'Search products or companies…',
                'ఉత్పత్తులు లేదా కంపెనీలు వెతకండి…'
              )}
              className="w-full min-w-0 rounded-xl border border-slate-300 bg-white/80 py-2.5 pl-10 pr-10 text-xs font-semibold text-slate-900 shadow-2xs transition focus:border-emerald-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label={t('Clear search', 'వెతకడాన్ని క్లియర్ చేయండి')}
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
            {AGCI_INPUT_CATEGORIES.map((cat) => {
              const meta = cat.id === 0 ? null : CATEGORY_META[cat.id];
              const Icon = meta?.icon;
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-emerald-700 text-white shadow-xs hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500'
                      : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300'
                  }`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" />}
                  <span>{cat.id === 0 ? t('All', 'అన్నీ') : t(meta!.en, meta!.te)}</span>
                  <span className="rounded-full bg-white/20 px-1.5 py-0.5 text-[10px]">
                    {categoryCounts[cat.id] ?? 0}
                  </span>
                </button>
              );
            })}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-400"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t('Reset', 'రీసెట్')}</span>
              </button>
            )}
          </div>
        </section>
        {/* Results bar */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-1 text-xs">
          <span className="font-bold text-slate-600 dark:text-slate-400">
            {t('Showing', 'చూపిస్తున్నవి')}{' '}
            <strong className="font-black text-slate-900 dark:text-white">{filtered.length}</strong>{' '}
            {t('products across', 'ఉత్పత్తులు —')}{' '}
            <strong className="font-black text-slate-900 dark:text-white">{companies.length}</strong>{' '}
            {t('companies', 'కంపెనీలు')}
          </span>
          {companies.length > 1 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={expandAll}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {t('Expand all', 'అన్నీ విస్తరించు')}
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
              >
                {t('Collapse all', 'అన్నీ కుదించు')}
              </button>
            </div>
          )}
        </div>

        {/* Company-wise groups */}
        {loading && products === null ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t('Loading agri inputs catalogue…', 'వ్యవసాయ ఇన్పుట్‌లు లోడ్ అవుతున్నాయి…')}
          </div>
        ) : companies.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs font-semibold text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            {t('No products match your search.', 'మీ వెతకడానికి ఉత్పత్తులు లేవు.')}
          </div>
        ) : (
          <div className="space-y-3">
            {visibleCompanies.map((group) => {
              const cat0 = group.products[0] ? CATEGORY_META[group.products[0].category] : null;
              return (
                <div
                  key={group.company}
                  className="portal-card overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleCompany(group.company)}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    aria-expanded={group.isOpen}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-800/60">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-black text-slate-900 dark:text-white">
                        {group.company}
                      </span>
                      <span className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {group.products.length}{' '}
                        {group.products.length === 1
                          ? t('product', 'ఉత్పత్తి')
                          : t('products', 'ఉత్పత్తులు')}
                        {cat0 && category === 0 ? ` · ${t(cat0.en, cat0.te)}` : ''}
                      </span>
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${group.isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {group.isOpen && (
                    <div className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                        {group.visibleProducts.map((p) => {
                          const meta = CATEGORY_META[p.category];
                          const Icon = meta?.icon ?? Package;
                          const packLabel = [p.pack, p.unit].filter(Boolean).join(' ');
                          return (
                            <div
                              key={p.id}
                              className="flex flex-col rounded-xl border border-emerald-900/10 bg-emerald-50/40 p-3 transition-colors hover:border-emerald-700/25 hover:bg-emerald-50/70 dark:border-emerald-300/15 dark:bg-emerald-950/25 dark:hover:border-emerald-300/25 dark:hover:bg-emerald-950/40"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-bold leading-snug text-slate-900 dark:text-white">
                                  {p.name}
                                </p>
                                {category === 0 && meta && (
                                  <span
                                    className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.chip}`}
                                  >
                                    <Icon className="h-3 w-3" aria-hidden="true" />
                                    {t(meta.en, meta.te)}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                {p.brand || group.company}
                                {packLabel ? ` · ${packLabel}` : ''}
                              </p>
                              <div className="mt-2 flex items-end justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                                  {p.gst > 0 && (
                                    <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 dark:bg-slate-700/70">
                                      GST {p.gst}%
                                    </span>
                                  )}
                                </div>
                                <div className="text-right">
                                  <span className="block text-[9px] font-bold uppercase tracking-wide text-slate-400">
                                    {t('MRP', 'MRP')}
                                  </span>
                                  <span
                                    className={`text-sm font-black ${
                                      p.mrp > 0
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-slate-400 dark:text-slate-500'
                                    }`}
                                  >
                                    {formatMrp(p.mrp)}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {group.truncated && (
                        <p className="mt-2 text-center text-[11px] font-semibold text-slate-400">
                          {t(
                            'Showing first products — refine your search to see the rest.',
                            'ముందు ఉత్పత్తులు మాత్రమే — మిగిలినవి కోసం వెతకండి.'
                          )}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

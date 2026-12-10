import React, { useEffect, useState } from 'react';
import { Check, ChevronRight, Home, Scale, TestTubes, Store, LayoutGrid, Gavel, ClipboardCheck } from 'lucide-react';
import { useLanguage } from '../../shared/context/LanguageContext';
import { useIdleAutoClose } from '../../shared/hooks/useIdleAutoClose';

interface MobileBottomNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  isAdminUser?: boolean;
}

const ENFORCEMENT_PAGES = new Set([
  'acts-and-orders',
  'enforcement-tracker',
  'inspection-enforcement',
  'license-services',
  'seed-dealer-inspection',
  'fertilizer-dealer-inspection',
  'insecticide-dealer-inspection',
]);

const SAMPLING_PAGES = new Set(['forms']);

const DEALER_PAGES = new Set(['dealers', 'dealer-management']);

const ENFORCEMENT_VIEWS = [
  {
    label: 'Tracker',
    labelTe: 'ట్రాకర్',
    desc: 'Deadlines & risk',
    descTe: 'గడువులు & రిస్క్',
    icon: Gavel,
    target: 'enforcement-tracker',
  },
  {
    label: 'Action',
    labelTe: 'చర్య',
    desc: 'Notices & orders',
    descTe: 'నోటీసులు & ఆర్డర్లు',
    icon: ClipboardCheck,
    target: 'inspection-enforcement',
  },
];

type TabId = 'home' | 'enforcement' | 'sampling' | 'dealers' | 'more';

function activeTabFor(page: string): TabId {
  if (page === 'dashboard' || page === 'dealer-portal') return 'home';
  if (ENFORCEMENT_PAGES.has(page)) return 'enforcement';
  if (SAMPLING_PAGES.has(page)) return 'sampling';
  if (DEALER_PAGES.has(page)) return 'dealers';
  return 'more';
}

export function MobileBottomNav({ currentPage, onNavigate, isAdminUser = false }: MobileBottomNavProps) {
  const { t } = useLanguage();
  const active = activeTabFor(currentPage);
  const [enforcementOpen, setEnforcementOpen] = useState(false);
  const resetEnforcementIdle = useIdleAutoClose(enforcementOpen, () => setEnforcementOpen(false));

  useEffect(() => {
    if (!enforcementOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setEnforcementOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enforcementOpen]);

  const tabs: { id: TabId; label: string; labelTe: string; icon: typeof Home; target: string }[] = [
    { id: 'dealers', label: 'Dealers', labelTe: 'డీలర్లు', icon: Store, target: isAdminUser ? 'dealer-management' : 'dealers' },
    { id: 'sampling', label: 'Sampling', labelTe: 'సాంప్లింగ్', icon: TestTubes, target: 'forms' },
    { id: 'home', label: 'Home', labelTe: 'హోమ్', icon: Home, target: 'dashboard' },
    { id: 'enforcement', label: 'Enforcement', labelTe: 'ఎన్‌ఫోర్స్‌మెంట్', icon: Scale, target: 'enforcement-tracker' },
    { id: 'more', label: 'More', labelTe: 'మరిన్ని', icon: LayoutGrid, target: 'all-modules' },
  ];

  return (
    <nav
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
      aria-label={t('Primary navigation', 'ప్రాథమిక నావిగేషన్')}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-[22px] border border-amber-400/35 bg-gradient-to-r from-emerald-950/95 via-green-900/95 to-emerald-950/95 px-1.5 shadow-[0_12px_36px_rgba(6,78,59,0.38)] ring-1 ring-amber-300/15 backdrop-blur-2xl dark:border-amber-400/30 dark:from-emerald-950/95 dark:via-green-950/95 dark:to-emerald-950/95">
        <div className="flex h-[58px] items-center justify-around gap-0.5">
          {tabs.map((tab) => {
            const isActive = active === tab.id;
            const Icon = tab.icon;
            const isEnforcement = tab.id === 'enforcement';
            const highlighted = isActive || (isEnforcement && enforcementOpen);
            return (
              <div key={tab.id} className="relative flex min-w-0 flex-1">
              <button
                type="button"
                onClick={() => {
                  if (isEnforcement) {
                    setEnforcementOpen((open) => !open);
                  } else {
                    setEnforcementOpen(false);
                    onNavigate(tab.target);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                aria-haspopup={isEnforcement ? 'menu' : undefined}
                aria-expanded={isEnforcement ? enforcementOpen : undefined}
                className="group relative flex min-w-0 flex-1 select-none flex-col items-center justify-center gap-1 rounded-2xl py-1 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 active:scale-[0.95]"
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-xl transition-all duration-200 ease-out ${
                    highlighted
                      ? 'bg-gradient-to-br from-amber-400 via-yellow-300 to-amber-300 text-emerald-950 shadow-sm shadow-amber-500/30'
                      : 'text-emerald-100/75 group-hover:bg-white/10 group-hover:text-amber-100'
                  }`}
                >
                  <Icon
                    className={`h-[17px] w-[17px] transition-transform duration-200 ease-out ${highlighted ? 'scale-105' : 'group-hover:-translate-y-px'}`}
                    strokeWidth={highlighted ? 2.4 : 1.9}
                  />
                </span>
                <span
                  className={`max-w-full truncate text-[10px] leading-none tracking-tight transition-colors duration-200 ${
                    highlighted
                      ? 'font-extrabold text-amber-200'
                      : 'font-semibold text-emerald-100/75 group-hover:text-amber-100'
                  }`}
                >
                  {t(tab.label, tab.labelTe)}
                </span>
              </button>
              {isEnforcement && enforcementOpen && (
                <>
                  <div
                    className="animate-overlay-in fixed inset-0 z-40 bg-slate-950/25 backdrop-blur-[1px] dark:bg-slate-950/50"
                    onClick={() => setEnforcementOpen(false)}
                    aria-hidden
                  />
                  <div
                    role="menu"
                    aria-label={t('Enforcement views', 'అమలు వీక్షణలు')}
                    className="animate-pop-in absolute bottom-[calc(100%+14px)] right-0 z-50 w-56 origin-bottom-right overflow-hidden rounded-2xl border border-slate-200/80 bg-white/95 shadow-2xl shadow-slate-950/20 backdrop-blur-2xl dark:border-slate-700/80 dark:bg-slate-900/95"
                    onPointerMove={resetEnforcementIdle}
                    onPointerDown={resetEnforcementIdle}
                  >
                    {/* Sheet grip — signals a transient sheet, not a permanent panel */}
                    <div className="flex justify-center pb-1 pt-2.5" aria-hidden>
                      <span className="h-1 w-9 rounded-full bg-slate-200 dark:bg-slate-700" />
                    </div>
                    <div className="flex items-center gap-2.5 px-4 pb-2 pt-0.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-white shadow-sm">
                        <Scale className="h-3.5 w-3.5" strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-black leading-tight text-slate-900 dark:text-white">
                          {t('Enforcement', 'ఎన్‌ఫోర్స్‌మెంట్')}
                        </p>
                        <p className="text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
                          {t('Choose a view', 'వీక్షణను ఎంచుకోండి')}
                        </p>
                      </div>
                    </div>
                    <div className="mx-3.5 h-px bg-slate-100 dark:bg-slate-800" aria-hidden />
                    <div className="p-1.5">
                      {ENFORCEMENT_VIEWS.map((view) => {
                        const ViewIcon = view.icon;
                        const viewActive = currentPage === view.target;
                        return (
                          <button
                            key={view.target}
                            type="button"
                            role="menuitem"
                            aria-current={viewActive ? 'page' : undefined}
                            onClick={() => {
                              setEnforcementOpen(false);
                              onNavigate(view.target);
                            }}
                            className={`group/view flex w-full items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                              viewActive
                                ? 'bg-emerald-50 dark:bg-emerald-950/60'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/70'
                            }`}
                          >
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                                viewActive
                                  ? 'bg-emerald-700 text-white shadow-sm'
                                  : 'bg-slate-100 text-slate-500 group-hover/view:bg-emerald-100 group-hover/view:text-emerald-700 dark:bg-slate-800 dark:text-slate-400 dark:group-hover/view:bg-emerald-950/60 dark:group-hover/view:text-emerald-300'
                              }`}
                            >
                              <ViewIcon className="h-4 w-4" strokeWidth={2.1} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className={`block text-xs font-black leading-tight ${viewActive ? 'text-emerald-900 dark:text-emerald-100' : 'text-slate-900 dark:text-slate-100'}`}>
                                {t(view.label, view.labelTe)}
                              </span>
                              <span className="block truncate text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
                                {t(view.desc, view.descTe)}
                              </span>
                            </span>
                            {viewActive ? (
                              <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={2.5} aria-hidden />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-300 transition-transform duration-200 group-hover/view:translate-x-0.5 group-hover/view:text-slate-500 dark:text-slate-600 dark:group-hover/view:text-slate-300" strokeWidth={2.2} aria-hidden />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
              </div>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

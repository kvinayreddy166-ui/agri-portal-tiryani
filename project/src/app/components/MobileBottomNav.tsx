import React from 'react';
import { Home, Scale, TestTubes, Store, LayoutGrid } from 'lucide-react';
import { useLanguage } from '../../shared/context/LanguageContext';

interface MobileBottomNavProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  isAdminUser?: boolean;
  sidebarOpenDesktop?: boolean;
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

type TabId = 'home' | 'enforcement' | 'sampling' | 'dealers' | 'more';

function activeTabFor(page: string): TabId {
  if (page === 'dashboard' || page === 'dealer-portal') return 'home';
  if (ENFORCEMENT_PAGES.has(page)) return 'enforcement';
  if (SAMPLING_PAGES.has(page)) return 'sampling';
  if (DEALER_PAGES.has(page)) return 'dealers';
  return 'more';
}

export function MobileBottomNav({ currentPage, onNavigate, isAdminUser = false, sidebarOpenDesktop = true }: MobileBottomNavProps) {
  const { t } = useLanguage();
  const active = activeTabFor(currentPage);

  const tabs: { id: TabId; label: string; labelTe: string; icon: typeof Home; target: string }[] = [
    { id: 'dealers', label: 'Dealers', labelTe: 'డీలర్లు', icon: Store, target: isAdminUser ? 'dealer-management' : 'dealers' },
    { id: 'sampling', label: 'Sampling', labelTe: 'సాంప్లింగ్', icon: TestTubes, target: 'forms' },
    { id: 'home', label: 'Home', labelTe: 'హోమ్', icon: Home, target: 'dashboard' },
    { id: 'enforcement', label: 'Enforcement', labelTe: 'ఎన్‌ఫోర్స్‌మెంట్', icon: Scale, target: 'inspection-enforcement' },
    { id: 'more', label: 'More', labelTe: 'మరిన్ని', icon: LayoutGrid, target: 'all-modules' },
  ];

  return (
    <nav
      className={`pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:transition-[padding] lg:duration-300 lg:ease-[cubic-bezier(0.32,0.72,0,1)] ${
        sidebarOpenDesktop ? 'lg:pl-72' : 'lg:pl-0'
      }`}
      aria-label={t('Primary navigation', 'ప్రాథమిక నావిగేషన్')}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      <div className="pointer-events-auto mx-auto max-w-md rounded-[22px] border border-amber-400/35 bg-gradient-to-r from-emerald-950/95 via-green-900/95 to-emerald-950/95 px-1.5 shadow-[0_12px_36px_rgba(6,78,59,0.38)] ring-1 ring-amber-300/15 backdrop-blur-2xl dark:border-amber-400/30 dark:from-emerald-950/95 dark:via-green-950/95 dark:to-emerald-950/95">
        <div className="flex h-[58px] items-center justify-around gap-0.5">
          {tabs.map((tab) => {
            const isActive = active === tab.id;
            const Icon = tab.icon;
            return (
              <div key={tab.id} className="relative flex min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onNavigate(tab.target)}
                aria-current={isActive ? 'page' : undefined}
                className="group relative flex min-w-0 flex-1 select-none flex-col items-center justify-center gap-1 rounded-2xl py-1 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-amber-300 active:scale-[0.95]"
              >
                <span
                  className={`flex h-7 w-11 items-center justify-center rounded-xl transition-all duration-200 ease-out ${
                    isActive
                      ? 'bg-gradient-to-br from-amber-400 via-yellow-300 to-amber-300 text-emerald-950 shadow-sm shadow-amber-500/30'
                      : 'text-emerald-100/75 group-hover:bg-white/10 group-hover:text-amber-100'
                  }`}
                >
                  <Icon
                    className={`h-[17px] w-[17px] transition-transform duration-200 ease-out ${isActive ? 'scale-105' : 'group-hover:-translate-y-px'}`}
                    strokeWidth={isActive ? 2.4 : 1.9}
                  />
                </span>
                <span
                  className={`max-w-full truncate text-[10px] leading-none tracking-tight transition-colors duration-200 ${
                    isActive
                      ? 'font-extrabold text-amber-200'
                      : 'font-semibold text-emerald-100/75 group-hover:text-amber-100'
                  }`}
                >
                  {t(tab.label, tab.labelTe)}
                </span>
              </button>
              </div>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

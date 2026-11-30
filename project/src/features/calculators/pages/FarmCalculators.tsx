import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Bug, Calculator, Droplets, FlaskConical, Loader2, PackageCheck, Ruler, Sprout, TrendingUp, Wheat } from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { ToolkitPageHeader } from '../../../shared/components/ui/ToolkitPageHeader';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import { useAuth } from '../../../shared/context/AuthContext';

const AcreageCalculator = lazy(() => import('./AcreageCalculator').then((m) => ({ default: m.AcreageCalculator })));
const FertilizerCalculator = lazy(() => import('./FertilizerCalculator').then((m) => ({ default: m.FertilizerCalculator })));
const IrrigationCalculator = lazy(() => import('./IrrigationCalculator').then((m) => ({ default: m.IrrigationCalculator })));
const PesticideCalculator = lazy(() => import('./PesticideCalculator').then((m) => ({ default: m.PesticideCalculator })));
const PlantPopulationCalculator = lazy(() => import('./PlantPopulationCalculator').then((m) => ({ default: m.PlantPopulationCalculator })));
const ProfitabilityCalculator = lazy(() => import('./ProfitabilityCalculator').then((m) => ({ default: m.ProfitabilityCalculator })));
const SeedRateCalculator = lazy(() => import('./SeedRateCalculator').then((m) => ({ default: m.SeedRateCalculator })));
const SoilHealthMeter = lazy(() => import('./SoilHealthMeter').then((m) => ({ default: m.SoilHealthMeter })));

type EmbeddedCalculatorProps = { embedded?: boolean };
type CalculatorComponent = React.LazyExoticComponent<React.ComponentType<EmbeddedCalculatorProps>>;

const calculatorItems: Array<{
  title: string;
  titleTe: string;
  description: string;
  descriptionTe: string;
  path: string;
  component: CalculatorComponent;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  accent: string;
  headerGradient: string;
  text: string;
}> = [
  {
    title: 'Area Calculator',
    titleTe: 'విస్తీర్ణ కాలిక్యులేటర్',
    description: 'Convert acres, hectares, cents and guntas.',
    descriptionTe: 'ఎకరాలు, హెక్టార్లు, సెంట్లు మరియు గుంటలను మార్చండి.',
    path: '/officer-toolkit/acreage-calculator',
    component: AcreageCalculator,
    icon: Ruler,
    accent: 'from-sky-600 to-cyan-700',
    headerGradient: 'from-sky-600 via-cyan-600 to-teal-700',
    text: 'text-sky-700 dark:text-sky-300',
  },
  {
    title: 'Fertilizer Calculator',
    titleTe: 'ఎరువుల కాలిక్యులేటర్',
    description: 'Use crop recommendation or manual nutrients.',
    descriptionTe: 'పోషక అవసరాల ఆధారంగా ఎరువు పరిమాణాన్ని లెక్కించండి.',
    path: '/officer-toolkit/fertilizer-calculator',
    component: FertilizerCalculator,
    icon: PackageCheck,
    accent: 'from-emerald-600 to-green-700',
    headerGradient: 'from-emerald-600 via-teal-700 to-emerald-800',
    text: 'text-emerald-700 dark:text-emerald-300',
  },
  {
    title: 'Irrigation Calculator',
    titleTe: 'నీటిపారుదల కాలిక్యులేటర్',
    description: 'Calculate pump run hours for drip & sprinkler.',
    descriptionTe: 'బిందు మరియు తుంపర సేద్యానికి పంపు పనివేళలను లెక్కించండి.',
    path: '/officer-toolkit/irrigation-calculator',
    component: IrrigationCalculator,
    icon: Droplets,
    accent: 'from-blue-600 to-indigo-600',
    headerGradient: 'from-cyan-600 via-sky-600 to-blue-700',
    text: 'text-blue-700 dark:text-blue-300',
  },
  {
    title: 'Pesticide Calculator',
    titleTe: 'పురుగుమందు కాలిక్యులేటర్',
    description: 'Enter dose, tank and area for spray quantity.',
    descriptionTe: 'క్రియాశీల పదార్థం లేదా లీటరుకు మోతాదుతో పురుగుమందు పరిమాణాన్ని లెక్కించండి.',
    path: '/officer-toolkit/pesticide-calculator',
    component: PesticideCalculator,
    icon: Bug,
    accent: 'from-orange-500 to-red-600',
    headerGradient: 'from-rose-600 via-rose-500 to-red-700',
    text: 'text-orange-700 dark:text-orange-300',
  },
  {
    title: 'Plant Population Calculator',
    titleTe: 'మొక్కల జనాభా కాలిక్యులేటర్',
    description: 'Enter spacing and get plants per field.',
    descriptionTe: 'వరుస మరియు మొక్కల మధ్య దూరంతో మొక్కల సంఖ్యను లెక్కించండి.',
    path: '/officer-toolkit/plant-population-calculator',
    component: PlantPopulationCalculator,
    icon: Sprout,
    accent: 'from-teal-600 to-cyan-700',
    headerGradient: 'from-green-600 via-emerald-600 to-teal-700',
    text: 'text-teal-700 dark:text-teal-300',
  },
  {
    title: 'Crop Profitability Calculator',
    titleTe: 'పంట లాభదాయకత కాలిక్యులేటర్',
    description: 'Calculate cost of cultivation, yield and net profit.',
    descriptionTe: 'సాగు ఖర్చు, దిగుబడి మరియు నికర లాభాన్ని లెక్కించండి.',
    path: '/officer-toolkit/profitability-calculator',
    component: ProfitabilityCalculator,
    icon: TrendingUp,
    accent: 'from-amber-500 to-yellow-600',
    headerGradient: 'from-emerald-600 via-teal-700 to-emerald-800',
    text: 'text-amber-700 dark:text-amber-300',
  },
  {
    title: 'Seed Rate Calculator',
    titleTe: 'విత్తన మోతాదు కాలిక్యులేటర్',
    description: 'Enter population and seed label details.',
    descriptionTe: 'టెస్ట్ వెయిట్, మొలక శాతం మరియు మొక్కల సంఖ్యతో విత్తన అవసరాన్ని లెక్కించండి.',
    path: '/officer-toolkit/seed-rate-calculator',
    component: SeedRateCalculator,
    icon: Wheat,
    accent: 'from-lime-600 to-green-700',
    headerGradient: 'from-lime-600 via-green-600 to-emerald-700',
    text: 'text-lime-700 dark:text-lime-300',
  },
  {
    title: 'Soil Health Meter',
    titleTe: 'మట్టి ఆరోగ్య మీటర్',
    description: 'Assess soil test results & field indicators with instant health scoring and advisory.',
    descriptionTe: 'రసాయన పరీక్ష మరియు క్షేత్ర స్థాయి లక్షణాలతో మట్టి ఆరోగ్య స్కోర్ మరియు సిఫార్సులు పొందండి.',
    path: '/officer-toolkit/soil-health-meter',
    component: SoilHealthMeter,
    icon: FlaskConical,
    accent: 'from-violet-600 to-purple-700',
    headerGradient: 'from-teal-700 via-emerald-700 to-green-800',
    text: 'text-violet-700 dark:text-violet-300',
  },
];

export function FarmCalculators() {
  const navigate = useNavigate();
  const { t, language, toggleLanguage } = useLanguage();
  const { user, isAdminUser, isTestUser, isOfficerUser } = useAuth();
  const showCompactHeader = !user || isAdminUser || isTestUser || isOfficerUser;
  const [activePath, setActivePath] = useState<string | null>(null);

  const activeItem = calculatorItems.find((item) => item.path === activePath) ?? null;
  const ActiveComponent = activeItem?.component ?? null;

  useEffect(() => {
    if (!activePath) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setActivePath(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activePath]);

  return (
    <>
      <div className="space-y-4">
      <div className="mx-auto max-w-7xl px-4 pt-3 pb-1 sm:px-6 lg:px-8">
        {showCompactHeader ? (
          <ModulePageHeader
            className="mb-4"
            title={t('Farm Calculators', 'వ్యవసాయ కాలిక్యులేటర్లు')}
            subtitle={t('Area, Plant, Seed and Fertilizer Calculations', 'విస్తీరణ, మొక్కలు, విత్తనం మరియు ఎరువుల లెక్కలు')}
            icon={Calculator}
            onBack={!user ? () => navigate('/officer-toolkit') : undefined}
            actions={!user ? <LanguageToggle language={language} onClick={toggleLanguage} accent="emerald" /> : undefined}
          />
        ) : (
        <ToolkitPageHeader
          icon={FlaskConical}
          tone="emerald"
          variant="solid"
          eyebrow={t('Officer Toolkit', 'ఆఫీసర్ టూల్‌కిట్')}
          title={t('Farm Calculators', 'వ్యవసాయ కాలిక్యులేటర్లు')}
          subtitle={t('Area, Plant, Seed and Fertilizer Calculations', 'విస్తీరణ, మొక్కలు, విత్తనం మరియు ఎరువుల లెక్కలు')}
          fallbackPath="/dashboard"
          onBack={() => navigate('/officer-toolkit')}
          actions={
            <LanguageToggle
              language={language}
              onClick={toggleLanguage}
              tone="solid"
              accent="emerald"
            />
          }
          className="mb-0"
        />
        )}
      </div>

      <div className="mx-auto max-w-7xl px-4 pb-4 sm:px-6 sm:pb-6 lg:px-8 lg:pb-8">
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {calculatorItems.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => setActivePath(item.path)}
              className="group flex min-h-[84px] w-full cursor-pointer items-center gap-3.5 rounded-xl border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-slate-900 p-3.5 text-left shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-slate-300 dark:hover:border-slate-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/50 sm:p-4"
            >
              <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${item.accent} text-white shadow-md transition duration-200 group-hover:scale-105`}>
                <item.icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className={`text-sm font-bold leading-5 ${item.text}`}>{t(item.title, item.titleTe)}</h2>
                <p className="mt-0.5 text-xs font-medium leading-5 text-slate-500 dark:text-slate-400">{t(item.description, item.descriptionTe)}</p>
              </div>
            </button>
          ))}
        </section>
      </div>
      </div>

      {activeItem && ActiveComponent && (
        <div className="fixed inset-0 z-[90] m-0 flex items-center justify-center bg-slate-950/70 p-0 backdrop-blur-sm sm:p-4 print:static print:block print:bg-transparent print:p-0 print:backdrop-blur-none">
          <section className="flex h-full max-h-none w-full max-w-7xl flex-col overflow-hidden bg-white shadow-2xl dark:bg-slate-900 sm:h-auto sm:max-h-[94vh] sm:rounded-2xl print:h-auto print:max-h-none print:overflow-visible print:rounded-none print:bg-transparent print:shadow-none print:dark:bg-transparent">
            <header className={`relative flex shrink-0 items-start justify-between gap-3 border-b bg-gradient-to-r px-4 py-4 sm:px-6 ${activeItem.headerGradient} print:hidden`}>
              <div className="relative flex min-w-0 flex-1 items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs">
                  <activeItem.icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/80">
                    {t('Farm Calculators', 'వ్యవసాయ కాలిక్యులేటర్లు')}
                  </p>
                  <h2 className="max-w-full whitespace-normal text-base font-black leading-tight text-white sm:text-lg">
                    {t(activeItem.title, activeItem.titleTe)}
                  </h2>
                  <p className="mt-0.5 text-xs font-medium text-white/85">
                    {t(activeItem.description, activeItem.descriptionTe)}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 self-start">
                <LanguageToggle language={language} onClick={toggleLanguage} tone="solid" accent="emerald" />
                <button
                  type="button"
                  onClick={() => setActivePath(null)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
                >
                  {t('Close', 'మూసివేయి')}
                </button>
              </div>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto p-2.5 sm:p-3 print:overflow-visible print:p-0">
              <Suspense
                fallback={
                  <div className="flex min-h-[40vh] items-center justify-center">
                    <Loader2 className="h-8 w-8 animate-spin text-emerald-600" aria-hidden="true" />
                  </div>
                }
              >
                <ActiveComponent embedded />
              </Suspense>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

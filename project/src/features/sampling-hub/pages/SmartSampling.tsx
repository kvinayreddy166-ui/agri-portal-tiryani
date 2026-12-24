import React, { lazy, Suspense, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bug, FileText, Files, FlaskConical, Hash, HelpCircle, Loader2, Sprout } from 'lucide-react';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { useAuth } from '../../../shared/context/AuthContext';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { useBackButtonOverlay } from '../../../shared/hooks/useBackButtonOverlay';
import { SampleTargetsModal } from '../components/SampleTargetsModal';

const FertilizerStatutoryPdfTool = lazy(() =>
  import('../components/FertilizerStatutoryPdfTool').then((module) => ({ default: module.FertilizerStatutoryPdfTool }))
);
const PesticideStatutoryPdfTool = lazy(() =>
  import('../components/PesticideStatutoryPdfTool').then((module) => ({ default: module.PesticideStatutoryPdfTool }))
);
const SeedForms = lazy(() =>
  import('./SeedForms').then((module) => ({ default: module.SeedForms }))
);

const SAMPLE_CATEGORIES = [
  {
    id: 'fertilizers',
    label: 'Fertilizer',
    telugu: 'ఎరువులు',
    forms: 'Form O, covering letter & sample memo',
    icon: FlaskConical,
    tone: 'sky',
    tile: 'bg-sky-50 text-sky-600 ring-1 ring-sky-200/70 dark:bg-sky-950/40 dark:text-sky-300 dark:ring-sky-800/50',
  },
  {
    id: 'seed',
    label: 'Seed',
    telugu: 'విత్తనాలు',
    forms: 'Form II, Form V, Form VI & Form VIII',
    icon: Sprout,
    tone: 'emerald',
    tile: 'bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70 dark:bg-emerald-950/40 dark:text-emerald-300 dark:ring-emerald-800/50',
  },
  {
    id: 'pesticides',
    label: 'Pesticide',
    telugu: 'పురుగుమందులు',
    forms: 'Insecticide sample forms & covering letter',
    icon: Bug,
    tone: 'amber',
    tile: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200/70 dark:bg-amber-950/40 dark:text-amber-300 dark:ring-amber-800/50',
  },
];

const BRIGHT_GREEN_SELECTED =
  'border-emerald-600 bg-gradient-to-br from-emerald-600 to-emerald-700 text-white shadow-md shadow-emerald-900/15';

const CATEGORY_SELECTED_STYLES: Record<string, string> = {
  sky: BRIGHT_GREEN_SELECTED,
  emerald: BRIGHT_GREEN_SELECTED,
  amber: BRIGHT_GREEN_SELECTED,
};

const FALLBACK_SELECTED_STYLE = BRIGHT_GREEN_SELECTED;

export function SamplingHub() {
  const { t } = useLanguage();
  const { isAdminUser, isOfficerUser } = useAuth();
  const navigate = useNavigate();
  const [category, setCategory] = useState('fertilizers');
  const [toolOpen, setToolOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [seedInstructionOpen, setSeedInstructionOpen] = useState(true);
  const toolOverlay = useBackButtonOverlay('sampling-hub-tool', () => setToolOpen(false));

  const openTool = () => {
    setSeedInstructionOpen(true);
    toolOverlay.pushOverlay();
    setToolOpen(true);
  };

  const closeTool = () => {
    toolOverlay.releaseOverlay();
    setToolOpen(false);
  };

  return (
    <div className="mx-auto w-full max-w-6xl space-y-4">
      <ModulePageHeader
        title={t('Smart Sampling', 'స్మార్ట్ సాంప్లింగ్')}
        subtitle={t(
          'Create sample drawal details and generate the required statutory forms.',
          'నమూనా వివరాలను సృష్టించండి మరియు అవసరమైన చట్టబద్ధ ఫారాలను సృష్టించండి.'
        )}
        icon={Files}
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 md:gap-4">
        {SAMPLE_CATEGORIES.map((item) => {
          const Icon = item.icon;
          const selected = category === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setCategory(item.id)}
              className={`relative flex min-h-[48px] sm:h-[52px] items-center overflow-hidden rounded-xl border px-3.5 py-2.5 text-left transition duration-200 ${
                selected
                  ? (CATEGORY_SELECTED_STYLES[item.tone] ?? FALLBACK_SELECTED_STYLE)
                  : 'border-slate-200/90 bg-white text-slate-800 shadow-sm hover:border-slate-400/50 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100'
              }`}
            >
              <div className="flex w-full items-center gap-2.5">
                <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${selected ? 'bg-white/15 text-white' : item.tile}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <h2 className="min-w-0 flex-1 truncate text-sm font-black font-[var(--font-heading)]">{t(item.label, item.telugu)}</h2>
                {selected && <span className="shrink-0 text-xs font-black text-white">✓</span>}
              </div>
            </button>
          );
        })}
      </div>

      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-xl font-black text-slate-900 dark:text-white font-[var(--font-heading)]">
          {t('New Sample Drawal', 'కొత్త నమూనా డ్రాయింగ్')}
        </h2>
        <p className="mt-1 text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">
          {t(
            'Fill the sample details once — the required forms are generated in departmental format, ready for PDF and Word.',
            'నమూనా వివరాలను ఒకసారి నింపండి — అవసరమైన ఫారాలు శాఖా ఫార్మాట్‌లో సిద్ధమవుతాయి.'
          )}
        </p>
        <div className="mt-3.5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {(isAdminUser || isOfficerUser) && (
            <button
              type="button"
              onClick={() => setTargetsOpen(true)}
              className="group relative inline-flex w-full sm:w-auto items-center justify-center gap-2 overflow-hidden rounded-lg border border-emerald-600/50 bg-gradient-to-br from-emerald-50 to-emerald-100/70 px-3.5 py-2 text-xs sm:text-sm font-black text-emerald-800 shadow-sm transition hover:border-emerald-600 hover:from-emerald-100 hover:to-emerald-200/70 hover:shadow-md dark:border-emerald-500/40 dark:from-emerald-950/50 dark:to-emerald-900/30 dark:text-emerald-200"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-700 text-white shadow-sm transition group-hover:scale-105">
                <Hash className="h-3.5 w-3.5" />
              </span>
              {t('Sample Code Targets', 'నమూనా కోడ్ లక్ష్యాలు')}
            </button>
          )}
          <button
            type="button"
            onClick={openTool}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-lg border border-transparent bg-gradient-to-r from-emerald-800 to-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-black text-white shadow-sm shadow-emerald-950/20 transition hover:from-emerald-900 hover:to-emerald-800 hover:shadow-md"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-white/15 text-white shadow-sm">
              <FileText className="h-3.5 w-3.5" />
            </span>
            {t('Start New Sample Drawal', 'కొత్త నమూనా డ్రాయింగ్‌ను ప్రారంభించండి')}
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-emerald-900/10 bg-gradient-to-br from-emerald-50/60 via-white to-slate-50 p-5 shadow-sm dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/20">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600/10 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                <FlaskConical className="h-4 w-4" />
              </div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                {t('Dispatched Samples & Lab Tracker', 'పంపబడిన నమూనాలు & ల్యాబ్ ట్రాకర్')}
              </h3>
            </div>
            <p className="text-xs font-medium text-slate-600 dark:text-slate-400 max-w-2xl">
              {t(
                'Track laboratory test results for dispatched samples. Mark non-compliant findings statutorily: Misbranded for Pesticides, Not according to Specifications for Fertilizer, or Substandard for Seed.',
                'పంపబడిన నమూనాల ల్యాబ్ ఫలితాలను ట్రాక్ చేయండి: పురుగుమందుల కోసం మిస్‌బ్రాండెడ్, ఎరువుల కోసం స్పెసిఫికేషన్ల ప్రకారం లేదు, విత్తనాల కోసం సబ్‌స్టాండర్డ్‌గా గుర్తించండి.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/officer-toolkit/qc-dashboard?view=tracker&tab=samples')}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-600 to-yellow-500 px-4 py-2.5 text-xs font-black text-emerald-950 shadow-sm shadow-amber-900/20 transition hover:from-amber-500 hover:to-yellow-400"
          >
            <FlaskConical className="h-4 w-4" />
            <span>{t('Open Dispatched Samples Tracker →', 'డిస్పాచ్ నమూనాల ట్రాకర్ తెరవండి →')}</span>
          </button>
        </div>
      </section>

      {toolOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-4 text-white">
              <Loader2 className="h-8 w-8 animate-spin" />
            </div>
          }
        >
          {category === 'seed' ? (
            <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4">
              <section className="flex h-full max-h-none w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 sm:h-auto sm:max-h-[94vh]">
                <header className="relative flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-emerald-800/30 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-900 px-4 py-4 text-white sm:px-6 sm:py-5">
                  <div className="relative flex min-w-0 flex-1 items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs">
                      <Sprout className="h-5 w-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">Seed Sampling</p>
                      <h2 className="max-w-full whitespace-normal text-base font-bold leading-snug tracking-tight text-white sm:text-lg">Generate FORM II / FORM V / FORM VI / FORM VIII</h2>
                    </div>
                  </div>
                  <div className="relative flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSeedInstructionOpen(true)}
                      className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-white/25"
                      title="View Seed Sample Drawal Procedure"
                    >
                      <HelpCircle className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Procedure</span>
                    </button>
                    <button
                      type="button"
                      onClick={closeTool}
                      className="relative inline-flex shrink-0 items-center justify-center rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:border-red-700 hover:bg-red-700"
                      aria-label="Close seed PDF generator"
                    >
                      Close
                    </button>
                  </div>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
                  <SeedForms
                    showInstructionModal={seedInstructionOpen}
                    setShowInstructionModal={setSeedInstructionOpen}
                  />
                </div>
              </section>
            </div>
          ) : category === 'pesticides' ? (
            <PesticideStatutoryPdfTool onClose={closeTool} />
          ) : (
            <FertilizerStatutoryPdfTool onClose={closeTool} />
          )}
        </Suspense>
      )}

      <SampleTargetsModal open={targetsOpen} onClose={() => setTargetsOpen(false)} />
    </div>
  );
}

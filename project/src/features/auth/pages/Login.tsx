import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Home,
  Loader2,
  LockKeyhole,
  LogIn,
  Mail,
  Phone,
  ShieldCheck,
  Store,
} from 'lucide-react';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import { DEALER_DEFAULT_PASSWORD } from '../lib/dealerAuth';
import { translateDealerLoginError } from '../lib/dealerLoginMessages';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { recordSiteHit } from '../../../shared/lib/siteHits';
import { useLocation, useNavigate } from 'react-router-dom';
import { TurnstileWidget, type TurnstileWidgetHandle } from '../components/TurnstileWidget';
import { isTurnstileEnabled } from '../../../shared/lib/turnstile';
import { safeStorage } from '../../../shared/lib/safeStorage';
import { Spinner } from '../../../shared/components/ui/Spinner';

const PublicOfficerTools = React.lazy(() => import('./PublicOfficerTools').then((m) => ({ default: m.PublicOfficerTools })));

const ADMIN_EMAIL = 'k.vinayreddy166@gmail.com';
const TEST_EMAIL = 'test@gmail.com';

export function Login() {
  const location = useLocation();
  const navigate = useNavigate();
  const [loginMode, setLoginMode] = useState<'officer' | 'dealer'>('officer');
  const [officerEmail, setOfficerEmail] = useState('');
  const [officerPassword, setOfficerPassword] = useState('');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerPassword, setDealerPassword] = useState(DEALER_DEFAULT_PASSWORD);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const showOfficerToolkit = location.pathname === '/officer-toolkit';
  const showStatutoryForms = location.pathname === '/officer-toolkit/smart-sampling' || location.pathname === '/officer-toolkit/sampling-hub' || location.pathname === '/officer-toolkit/statutory-forms';
  const showFormsLibrary = location.pathname === '/officer-toolkit/forms-library';
  const calculatorOpen = location.pathname === '/officer-toolkit/acreage-calculator';
  const fertilizerCalculatorOpen = location.pathname === '/officer-toolkit/fertilizer-calculator';

  const { signIn, signInDealer } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const turnstileRef = useRef<TurnstileWidgetHandle>(null);

  useEffect(() => {
    const notice = safeStorage.getItem('agri_auth_notice');
    if (notice) {
      safeStorage.removeItem('agri_auth_notice');
      setError(notice);
    }
  }, []);
  const resetCaptcha = () => {
    setCaptchaToken(null);
    turnstileRef.current?.reset();
  };
  const requireCaptcha = () => {
    if (isTurnstileEnabled() && !captchaToken) {
      setError(t('Please complete the security verification below.', 'దయచేసి దిగువ సెక్యూరిటీ ధృవీకరణను పూర్తి చేయండి.'));
      return false;
    }
    return true;
  };
  const handleOfficerPasswordSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const targetEmail = officerEmail.trim().toLowerCase();
    if (!targetEmail || !officerPassword) {
      setError(t('Please enter both email and password.', 'దయచేసి ఇమెయిల్ మరియు పాస్వర్డ్ నమోదు చేయండి.'));
      return;
    }
    if (!requireCaptcha()) return;
    setLoading(true);
    const { error: signInErr } = await signIn(targetEmail, officerPassword, captchaToken ?? undefined);
    resetCaptcha();
    setLoading(false);
    if (signInErr) {
      setError(signInErr.message);
    } else {
      navigate('/dashboard');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    if (!requireCaptcha()) {
      setLoading(false);
      return;
    }

    if (loginMode === 'dealer') {
      const { error: signInError } = await signInDealer(dealerPhone, dealerPassword, captchaToken ?? undefined);
      resetCaptcha();
      if (signInError) {
        setError(translateDealerLoginError(signInError.message, language === 'te'));
      }
      setLoading(false);
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const { error: signInError } = await signIn(normalizedEmail, password, captchaToken ?? undefined);
    resetCaptcha();

    if (signInError) {
      setError(
        signInError.message.toLowerCase().includes('suspended')
          ? signInError.message
          : normalizedEmail === ADMIN_EMAIL
            ? t('Admin login failed. Please check the admin email and password.', 'Admin login failed. Please check the admin email and password.')
            : t('Login failed. Please use the assigned test login details.', 'Login failed. Please use the assigned test login details.')
      );
    } else if (normalizedEmail === TEST_EMAIL) {
      void recordSiteHit({ path: '/login/test-login', countOncePerSession: false });
    }

    setLoading(false);
  };

  if (showOfficerToolkit) {
    return null;
  }

  if (showStatutoryForms || showFormsLibrary || calculatorOpen || fertilizerCalculatorOpen) {
    return (
      <React.Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-white"><Spinner size="lg" className="text-[#166534]" label="Loading" /></div>}>
        <PublicOfficerTools />
      </React.Suspense>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] p-4 sm:p-6">
      {/* Subtle atmospheric field photography */}
      <img
        src="/images/paddy.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-15 mix-blend-luminosity"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#042112]/90 via-[#063b22]/75 to-[#042112]/80"
      />
      {/* Ambient light blooms */}
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/20 blur-[120px]" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-24 h-[28rem] w-[28rem] rounded-full bg-[#D89B18]/20 blur-[120px]" />

      <div className="relative z-10 w-full max-w-[26rem] lg:max-w-[58rem]">
        <div className="grid overflow-hidden rounded-3xl border border-white/15 bg-white shadow-[0_32px_80px_-24px_rgba(0,0,0,0.65)] animate-fadeIn lg:grid-cols-12">
          {/* ── Left Brand Panel (Desktop) ── */}
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#042112] via-[#073f24] to-[#0d5431] p-9 text-white lg:col-span-5 lg:flex">
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#D89B18]/20 blur-[80px]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full bg-emerald-400/20 blur-[80px]" />

            <div className="relative">
              <div className="flex items-center gap-3.5">
                <div className="rounded-full p-0.5 ring-2 ring-[#F5D27A]/60 shadow-lg">
                  <PortalLogo size="md" />
                </div>
                <div>
                  <h1 className="agronix-wordmark text-2xl font-extrabold tracking-[0.04em] text-white">
                    {t('Agronix', 'అగ్రోనిక్స్')}
                  </h1>
                  <p className="text-[11px] font-bold tracking-wide text-[#F5D27A]">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </p>
                </div>
              </div>

              <h2 className="mt-8 font-[var(--font-stylish)] text-2xl font-extrabold leading-snug text-white">
                {t(
                  'Statutory Intelligence & Field Enforcement',
                  'చట్టబద్ధ పర్యవేక్షణ & క్షేత్రస్థాయి డిజిటల్ వేదిక'
                )}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-emerald-100/80">
                {t(
                  'Unified portal for Agriculture Officers and authorized Input Dealers — built for fast inspections, smart sampling, and offline-first field work.',
                  'వ్యవసాయ అధికారులు మరియు అధీకృత ఇన్పుట్ డీలర్ల కోసం సమీకృత పోర్టల్ — వేగవంతమైన తనిఖీలు, స్మార్ట్ శాంప్లింగ్ మరియు ఆఫ్‌లైన్ ఫీల్డ్ సేవలు.'
                )}
              </p>

              <ul className="mt-7 space-y-3 border-t border-white/15 pt-6 text-xs font-semibold text-emerald-50/90">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D27A]" />
                  <span>{t('FCO 1985, Seeds Act 1966 & Insecticides Act 1968 ready', 'FCO 1985, విత్తనాల & పురుగుమందుల చట్టాల సదుపాయం')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D27A]" />
                  <span>{t('100% offline-capable PWA with automatic cloud sync', 'ఆటోమేటిక్ క్లౌడ్ సింక్‌తో 100% ఆఫ్‌లైన్ సదుపాయం')}</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F5D27A]" />
                  <span>{t('Full English & Telugu bilingual workspace', 'పూర్తి తెలుగు & ఇంగ్లీష్ ద్విభాషా సదుపాయం')}</span>
                </li>
              </ul>
            </div>

            <div className="relative mt-8 flex items-center justify-between border-t border-white/15 pt-4 text-[11px] font-semibold text-emerald-200/80">
              <span>{t('Kumurambheem Asifabad', 'కొమరం భీమ్ ఆసిఫాబాద్')}</span>
              <span className="text-[#F5D27A]">{t('Secure Portal', 'సురక్షిత పోర్టల్')}</span>
            </div>
          </aside>

          {/* ── Right Form Panel ── */}
          <section className="relative flex flex-col justify-center bg-white p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0f4c29] via-[#D89B18] to-[#0f4c29]" />

            <div className="mb-5 flex items-center justify-between">
              <Link
                to="/"
                className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-700/25 bg-emerald-50 px-3 text-xs font-bold text-[#0f4c29] transition hover:border-emerald-700/50 hover:bg-emerald-100 active:scale-95"
              >
                <Home className="h-3.5 w-3.5 text-[#0f4c29] transition-transform group-hover:scale-110" />
                <span>{t('Home', 'హోమ్')}</span>
              </Link>

              {/* Animated language toggle */}
              <div
                role="group"
                aria-label={language === 'en' ? 'Swap to Telugu' : 'Swap to English'}
                className="relative flex h-8 items-center rounded-full border border-emerald-700/25 bg-emerald-50 p-0.5 shadow-sm"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0.5 top-0.5 h-7 w-[calc(50%-2px)] rounded-full bg-gradient-to-r from-[#0f4c29] to-[#15803D] shadow-md ring-1 ring-[#D89B18]/40 transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${language === 'te' ? 'translate-x-[calc(100%+0px)]' : 'translate-x-0'}`}
                />
                <button
                  type="button"
                  onClick={() => language !== 'en' && toggleLanguage()}
                  aria-pressed={language === 'en'}
                  className={`relative z-10 flex h-7 w-9 items-center justify-center rounded-full text-[11px] font-black transition-colors duration-200 ${language === 'en' ? 'text-white' : 'text-[#4B5D52] hover:text-[#112119]'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => language !== 'te' && toggleLanguage()}
                  aria-pressed={language === 'te'}
                  className={`relative z-10 flex h-7 w-9 items-center justify-center rounded-full text-[11px] font-black transition-colors duration-200 ${language === 'te' ? 'text-white' : 'text-[#4B5D52] hover:text-[#112119]'}`}
                >
                  తె
                </button>
              </div>
            </div>

            <div className="w-full">
              {/* Mobile-only compact brand header */}
              <div className="mb-5 flex flex-col items-center gap-1.5 text-center animate-slide-up lg:hidden">
                <div className="login-logo-hero inline-flex rounded-full ring-2 ring-[#D89B18]/50 shadow-md">
                  <PortalLogo size="md" />
                </div>
                <div>
                  <h2 className="agronix-wordmark whitespace-nowrap text-xl font-extrabold tracking-[0.04em]">
                    <span className="text-[#0f4c29]">{t('Agronix', 'అగ్రోనిక్స్')}</span>
                  </h2>
                  <p className="text-[11px] font-bold text-[#9A6A14]">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </p>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="mb-5 grid animate-slide-up grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-[#f4f7f4] p-1 text-xs font-bold sm:text-sm">
                <button
                  type="button"
                  onClick={() => { setLoginMode('officer'); setError(null); setSuccessMessage(null); }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 transition ${
                    loginMode === 'officer'
                      ? 'bg-gradient-to-r from-[#0f4c29] to-[#15803D] text-white shadow-md ring-1 ring-[#D89B18]/35'
                      : 'text-[#4B5D52] hover:bg-white/70 hover:text-[#0f4c29]'
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  <span>{t('Officer', 'అధికారి')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('dealer'); setError(null); setSuccessMessage(null); }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 transition ${
                    loginMode === 'dealer'
                      ? 'bg-gradient-to-r from-[#0f4c29] to-[#15803D] text-white shadow-md ring-1 ring-[#D89B18]/35'
                      : 'text-[#4B5D52] hover:bg-white/70 hover:text-[#0f4c29]'
                  }`}
                >
                  <Store className="h-4 w-4 shrink-0" />
                  <span>{t('Dealer', 'డీలర్')}</span>
                </button>
              </div>

              {error && (
                <div className="mb-4 flex gap-2.5 rounded-xl border border-[#B3261E]/30 bg-[#FDF0EE] p-3.5 text-xs font-medium text-[#8C1D18] animate-shake sm:text-sm">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMessage && (
                <div className="mb-4 flex gap-2.5 rounded-xl border border-emerald-600/30 bg-emerald-50 p-3.5 text-xs font-medium text-[#0f4c29] animate-fadeIn sm:text-sm">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* ===================== OFFICER PORTAL ===================== */}
              {loginMode === 'officer' && (
                <div className="space-y-4 animate-slide-up">
                  <div className="mb-2">
                    <h3 className="font-[var(--font-stylish)] text-2xl font-extrabold tracking-tight text-[#112119]">
                      {t('Officer Sign In', 'అధికారి లాగిన్')}
                    </h3>
                    <p className="mt-1 text-xs text-[#4B5D52] sm:text-sm">
                      {t('Sign in with your registered email address and password', 'మీ నమోదైన ఇమెయిల్ చిరునామా మరియు పాస్‌వర్డ్‌తో లాగిన్ అవ్వండి')}
                    </p>
                  </div>

                  <form onSubmit={handleOfficerPasswordSignIn} className="space-y-4">
                    <LoginField
                      label={t('Registered Email Address', 'నమోదైన ఇమెయిల్ చిరునామా')}
                      icon={<Mail />}
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={officerEmail}
                      onChange={setOfficerEmail}
                      placeholder="officer@email.com / gmail.com"
                    />
                    <LoginField
                      label={t('Password', 'పాస్వర్డ్')}
                      icon={<LockKeyhole />}
                      type="password"
                      autoComplete="current-password"
                      value={officerPassword}
                      onChange={setOfficerPassword}
                      placeholder={t('Enter password', 'పాస్వర్డ్ నమోదు చేయండి')}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => navigate('/forgot-password')}
                        className="text-xs font-bold text-[#0f4c29] hover:text-emerald-700 hover:underline"
                      >
                        {t('Forgot password?', 'పాస్‌వర్డ్ మర్చిపోయారా?')}
                      </button>
                    </div>
                    <div className="flex min-h-[65px] items-center justify-center pt-1">
                      <TurnstileWidget
                        ref={turnstileRef}
                        theme="light"
                        onVerify={setCaptchaToken}
                        onExpire={() => setCaptchaToken(null)}
                        onError={() => setCaptchaToken(null)}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0f4c29] to-[#15803D] px-4 text-sm font-extrabold text-white shadow-lg shadow-emerald-950/20 transition hover:from-[#0b3d21] hover:to-[#166534] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : <LogIn className="h-4 w-4 shrink-0" />}
                      <span>{loading ? t('Signing in...', 'లాగిన్ అవుతోంది...') : t('Sign In as Officer', 'అధికారిగా లాగిన్ అవ్వండి')}</span>
                    </button>
                    <p className="pt-1 text-center text-xs text-[#4B5D52]">
                      {t("Don't have an account?", 'ఖాతా లేదా?')}{' '}
                      <button
                        type="button"
                        onClick={() => navigate('/register')}
                        className="font-extrabold text-[#9A6A14] hover:text-[#734C08] hover:underline"
                      >
                        {t('Sign up as Officer', 'అధికారిగా సైన్ అప్')}
                      </button>
                    </p>
                  </form>
                </div>
              )}

              {/* ===================== ADMIN / DEALER PORTAL ===================== */}
              {loginMode !== 'officer' && (
                <>
                  <div className="mb-4 animate-slide-up">
                    <h3 className="font-[var(--font-stylish)] text-2xl font-extrabold tracking-tight text-[#112119]">
                      {loginMode === 'dealer' ? t('Dealer Sign In', 'డీలర్ సైన్ ఇన్') : t('Admin Sign In', 'అడ్మిన్ సైన్ ఇన్')}
                    </h3>
                    <p className="mt-1 text-xs text-[#4B5D52] sm:text-sm">
                      {loginMode === 'dealer'
                        ? t('Access stock reports and allocations with registered phone', 'నమోదైన ఫోన్ నంబర్‌తో స్టాక్ రిపోర్టులు పొందండి')
                        : t('Administrative access', 'అధికారిక యాక్సెస్')}
                    </p>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-4 animate-slide-up">
                    {loginMode === 'dealer' ? (
                      <>
                        <LoginField label={t('Registered Phone Number', 'నమోదైన ఫోన్ నంబర్')} icon={<Phone />} type="tel" inputMode="tel" autoComplete="tel" value={dealerPhone} onChange={setDealerPhone} placeholder="9949497506" />
                        <LoginField label={t('Guest Password', 'గెస్ట్ పాస్వర్డ్')} icon={<LockKeyhole />} type="password" autoComplete="current-password" value={dealerPassword} onChange={setDealerPassword} />
                      </>
                    ) : (
                      <>
                        <LoginField label={t('Email Address', 'ఇమెయిల్ చిరునామా')} icon={<Mail />} type="email" inputMode="email" autoComplete="email" value={email} onChange={setEmail} placeholder={t('Enter email address', 'ఇమెయిల్ చిరునామా నమోదు చేయండి')} />
                        <LoginField label={t('Password', 'పాస్వర్డ్')} icon={<LockKeyhole />} type="password" autoComplete="current-password" value={password} onChange={setPassword} placeholder={t('Enter password', 'పాస్వర్డ్ నమోదు చేయండి')} />
                      </>
                    )}
                    {loginMode !== 'dealer' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => navigate('/forgot-password')}
                          className="text-xs font-bold text-[#0f4c29] hover:text-emerald-700 hover:underline"
                        >
                          {t('Forgot password?', 'పాస్‌వర్డ్ మర్చిపోయారా?')}
                        </button>
                      </div>
                    )}
                    <div className="flex min-h-[65px] items-center justify-center pt-1">
                      <TurnstileWidget
                        ref={turnstileRef}
                        theme="light"
                        onVerify={setCaptchaToken}
                        onExpire={() => setCaptchaToken(null)}
                        onError={() => setCaptchaToken(null)}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0f4c29] to-[#15803D] px-4 text-sm font-extrabold text-white shadow-lg shadow-emerald-950/20 transition hover:from-[#0b3d21] hover:to-[#166534] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {loading ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : loginMode === 'dealer' ? <Store className="h-4 w-4 shrink-0" /> : <LogIn className="h-4 w-4 shrink-0" />}
                      <span>{loading ? t('Signing in...', 'లాగిన్ అవుతోంది...') : loginMode === 'dealer' ? t('Dealer Sign In', 'డీలర్ లాగిన్') : t('Sign In', 'లాగిన్')}</span>
                    </button>
                  </form>
                </>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function LoginField({
  label,
  icon,
  type,
  value,
  onChange,
  placeholder,
  inputMode,
  autoComplete,
}: {
  label: string;
  icon: React.ReactElement;
  type: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  autoComplete?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const fieldId = useId();
  const isPassword = type === 'password';
  return (
    <div className="group">
      <label htmlFor={fieldId} className="mb-1.5 block text-xs font-bold text-[#1E3328] sm:text-sm">{label}</label>
      <div className="relative">
        {React.cloneElement(icon, {
          className: 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 transition-colors group-focus-within:text-emerald-700',
        })}
        <input
          id={fieldId}
          name={autoComplete || fieldId}
          type={isPassword && revealed ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode={inputMode}
          autoComplete={autoComplete}
          className={`h-11 w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 text-xs font-medium text-[#112119] shadow-xs outline-none transition placeholder:text-slate-400 hover:border-emerald-600/40 focus:border-emerald-600 focus:bg-white focus:ring-2 focus:ring-emerald-600/20 sm:text-sm ${isPassword ? 'pr-11' : 'pr-3.5'}`}
          placeholder={placeholder}
          required
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-emerald-50 hover:text-[#0f4c29]"
          >
            {revealed ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        )}
      </div>
    </div>
  );
}

export default Login;

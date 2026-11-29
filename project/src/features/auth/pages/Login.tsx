import React, { useEffect, useRef, useState } from 'react';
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
import { TurnstileWidget, type TurnstileWidgetHandle } from '../../../shared/components/security/TurnstileWidget';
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
      <React.Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-[#F5F2E8]"><Spinner size="lg" className="text-[#166534]" label="Loading" /></div>}>
        <PublicOfficerTools />
      </React.Suspense>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F2E8] [background-image:repeating-linear-gradient(90deg,transparent_0_34px,rgba(22,101,52,0.05)_34px_35px)] flex flex-col items-center justify-center p-3 sm:p-4">

        <div className="relative w-full max-w-[26rem]">
          <section className="relative flex flex-col justify-start overflow-hidden rounded-2xl border border-[#E2DAC4] bg-[#FFFDF6] p-5 shadow-sm animate-fadeIn sm:p-6">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#14532D] via-[#D89B18] to-[#14532D]" />
            
            <div className="flex items-center justify-between mb-3">
              <Link
                to="/"
                className="group inline-flex h-8 items-center gap-1.5 rounded-full border border-[#E2DAC4] bg-[#EFEAD9] px-3 text-xs font-bold text-[#14532D] transition hover:border-[#14532D]/50 hover:bg-[#E7EFE7] active:scale-95"
              >
                <Home className="h-3.5 w-3.5 text-[#166534] transition-transform group-hover:scale-110" />
                <span>{t('Home', 'హోమ్')}</span>
              </Link>
              {/* Animated language toggle */}
              <div
                role="group"
                aria-label={language === 'en' ? 'Swap to Telugu' : 'Swap to English'}
                className="relative flex h-8 items-center rounded-full border border-[#E2DAC4] bg-[#EFEAD9] p-0.5"
              >
                <span
                  aria-hidden="true"
                  className={`absolute left-0.5 top-0.5 h-7 w-[calc(50%-2px)] rounded-full bg-gradient-to-r from-[#1B6B3A] to-[#166534] shadow-md transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${language === 'te' ? 'translate-x-[calc(100%+0px)]' : 'translate-x-0'}`}
                />
                <button
                  type="button"
                  onClick={() => language !== 'en' && toggleLanguage()}
                  aria-pressed={language === 'en'}
                  className={`relative z-10 flex h-7 w-9 items-center justify-center rounded-full text-[10px] font-black transition-colors duration-200 ${language === 'en' ? 'text-white' : 'text-[#5A6B60] hover:text-[#17251E]'}`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => language !== 'te' && toggleLanguage()}
                  aria-pressed={language === 'te'}
                  className={`relative z-10 flex h-7 w-9 items-center justify-center rounded-full text-[10px] font-black transition-colors duration-200 ${language === 'te' ? 'text-white' : 'text-[#5A6B60] hover:text-[#17251E]'}`}
                >
                  తె
                </button>
              </div>
            </div>

            <div className="w-full">
              <div className="mb-4 flex flex-col items-center gap-1.5 text-center animate-slide-up">
                <div className="login-logo-hero inline-flex">
                  <PortalLogo size="md" />
                </div>
                <div>
                  <h2 className="agronix-wordmark whitespace-nowrap text-xl font-extrabold tracking-[0.04em]">
                    <span className="text-[#14532D]">{t('AGRO', 'అగ్రో')}</span>
                    <span className="text-[#8A6D1F]">{t('NIX', 'నిక్స్')}</span>
                  </h2>
                  <p className="text-xs font-semibold text-[#8A6D1F]">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </p>
                </div>
              </div>

              {/* Mode Switcher */}
              <div className="mb-4 grid animate-slide-up grid-cols-2 gap-1 rounded-xl bg-[#EFEAD9] p-1 text-xs sm:text-sm font-semibold ring-1 ring-inset ring-[#E2DAC4]">
                <button
                  type="button"
                  onClick={() => { setLoginMode('officer'); setError(null); setSuccessMessage(null); }}
                  className={`rounded-lg px-2 py-2 transition font-bold flex items-center justify-center gap-1.5 ${loginMode === 'officer' ? 'bg-[#14532D] text-[#F5F2E8] shadow-sm' : 'text-[#5A6B60] hover:text-[#17251E]'}`}
                >
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{t('Officer', 'అధికారి')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setLoginMode('dealer'); setError(null); setSuccessMessage(null); }}
                  className={`rounded-lg px-2 py-2 transition font-bold ${loginMode === 'dealer' ? 'bg-[#14532D] text-[#F5F2E8] shadow-sm' : 'text-[#5A6B60] hover:text-[#17251E]'}`}
                >
                  {t('Dealer', 'డీలర్')}
                </button>
              </div>

              {error && (
                <div className="mb-4 flex gap-2.5 rounded-xl border border-[#B3261E]/30 bg-[#FDF0EE] p-3.5 text-xs sm:text-sm text-[#8C1D18] animate-shake">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {successMessage && (
                <div className="mb-4 flex gap-2.5 rounded-xl border border-[#166534]/30 bg-[#E7EFE7] p-3.5 text-xs sm:text-sm text-[#14532D] animate-fadeIn">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* ===================== OFFICER PORTAL ===================== */}
              {loginMode === 'officer' && (
                <div className="space-y-4 animate-slide-up">
                  <div className="mb-2">
                    <h3 className="font-[var(--font-stylish)] text-xl font-extrabold tracking-tight text-[#17251E]">
                      {t('Officer Sign In', 'అధికారి లాగిన్')}
                    </h3>
                    <p className="mt-1 text-xs text-[#5A6B60]">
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
                        className="text-xs font-semibold text-[#166534] hover:underline"
                      >
                        {t('Forgot password?', 'పాస్‌వర్డ్ మర్చిపోయారా?')}
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14532D] hover:bg-[#1B6B3A] active:bg-[#0F3D22] px-4 text-sm font-bold text-[#F5F2E8] shadow-sm transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <LogIn className="h-4 w-4 shrink-0" />}
                      <span>{loading ? t('Signing in...', 'లాగిన్ అవుతోంది...') : t('Sign In as Officer', 'అధికారిగా లాగిన్ అవ్వండి')}</span>
                    </button>
                    <p className="pt-1 text-center text-xs text-[#5A6B60]">
                      {t("Don't have an account?", 'ఖాతా లేదా?')}{' '}
                      <button
                        type="button"
                        onClick={() => navigate('/register')}
                        className="font-semibold text-[#166534] hover:underline"
                      >
                        {t('Sign up as Officer', 'అధికారిగా సైన్ అప్')}
                      </button>
                    </p>
                    <div className="flex justify-center pt-1">
                      <TurnstileWidget
                        ref={turnstileRef}
                        onVerify={setCaptchaToken}
                        onExpire={() => setCaptchaToken(null)}
                        onError={() => setCaptchaToken(null)}
                      />
                    </div>
                  </form>

                </div>
              )}

              {/* ===================== ADMIN / DEALER PORTAL ===================== */}
              {loginMode !== 'officer' && (
                <>
                  <div className="mb-4 animate-slide-up">
                    <h3 className="font-[var(--font-stylish)] text-xl font-extrabold tracking-tight text-[#17251E]">
                      {loginMode === 'dealer' ? t('Dealer Sign In', 'డీలర్ సైన్ ఇన్') : t('Admin Sign In', 'అడ్మిన్ సైన్ ఇన్')}
                    </h3>
                    <p className="mt-1 text-xs text-[#5A6B60]">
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
                          className="text-xs font-semibold text-[#166534] hover:underline"
                        >
                          {t('Forgot password?', 'పాస్‌వర్డ్ మర్చిపోయారా?')}
                        </button>
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={loading}
                      className="mt-3 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#14532D] hover:bg-[#1B6B3A] active:bg-[#0F3D22] px-4 text-sm font-bold text-[#F5F2E8] shadow-sm transition active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : loginMode === 'dealer' ? <Store className="h-4 w-4 shrink-0" /> : <LogIn className="h-4 w-4 shrink-0" />}
                      <span>{loading ? t('Signing in...', 'లాగిన్ అవుతోంది...') : loginMode === 'dealer' ? t('Dealer Sign In', 'డీలర్ లాగిన్') : t('Sign In', 'లాగిన్')}</span>
                    </button>
                    <div className="flex justify-center pt-1">
                      <TurnstileWidget
                        ref={turnstileRef}
                        onVerify={setCaptchaToken}
                        onExpire={() => setCaptchaToken(null)}
                        onError={() => setCaptchaToken(null)}
                      />
                    </div>
                  </form>
                </>
              )}
            </div>
          </section>

          <div className="mt-5 pb-8" />
        </div>

    </div>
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
  const isPassword = type === 'password';
  return (
    <div className="group">
      <label className="mb-1.5 block text-xs sm:text-sm font-semibold text-[#3E4A42]">{label}</label>
      <div className="relative">
        {React.cloneElement(icon, {
          className: 'pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A8574] transition-colors group-focus-within:text-[#166534]',
        })}
        <input
          type={isPassword && revealed ? 'text' : type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode={inputMode}
          autoComplete={autoComplete}
          className={`h-10 w-full rounded-lg border border-[#E2DAC4] bg-[#FFFDF6] pl-10 text-xs sm:text-sm text-[#17251E] shadow-xs outline-none transition placeholder:text-[#8A8574] hover:border-[#C9BFA3] focus:border-[#166534] focus:bg-white focus:ring-2 focus:ring-[#166534]/20 ${isPassword ? 'pr-11' : 'pr-3.5'}`}
          placeholder={placeholder}
          required
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed((current) => !current)}
            aria-label={revealed ? 'Hide password' : 'Show password'}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#8A8574] transition hover:bg-[#EFEAD9] hover:text-[#17251E]"
          >
            {revealed ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
          </button>
        )}
      </div>
    </div>
  );
}

export default Login;

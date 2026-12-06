import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  User,
  UserCheck,
} from 'lucide-react';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { supabase } from '../../../shared/lib/supabase';
import { ResendOtpService } from '../services/resendOtpService';
import { getMandalsForDistrict, QUALIFICATION_OPTIONS } from '../../../shared/data/telanganaDistrictMandalData';
import {
  OFFICER_DESIGNATION_OPTIONS,
  OFFICER_DISTRICTS,
  OFFICER_DISTRICT_TO_MANDAL_KEY,
  officerShowsDivision,
  officerShowsMandal,
} from '../lib/officerProfileForm';

import { AuthStepper } from '../components/AuthStepper';
import { OtpInput } from '../components/OtpInput';
import { isPasswordCompliant, PASSWORD_RULES, passwordPolicyErrorMessage } from '../lib/passwordPolicy';

type SignUpStep = 'details' | 'otp' | 'password' | 'completed';

export function OfficerSignUp() {
  const navigate = useNavigate();
  const { language, toggleLanguage, t } = useLanguage();
  const { registerOfficer } = useAuth();

  const [step, setStep] = useState<SignUpStep>('details');
  const [districtOtherMode, setDistrictOtherMode] = useState(false);
  const [mandalOtherMode, setMandalOtherMode] = useState(false);
  const stepIndex = step === 'details' ? 0 : step === 'otp' ? 1 : 2;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Step 1: Officer details
  const [form, setForm] = useState({
    fullName: '',
    designation: 'AEO',
    qualification: '',
    qualificationOther: '',
    hrmsId: '',
    phone: '',
    district: 'Kumurambheem Asifabad',
    mandal: 'Tiryani',
    division: '',
    divisionOther: '',
    assignedCluster: '',
    email: '',
  });

  // Step 2: Email OTP
  const [otp, setOtp] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);

  // Step 3: Password creation
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [confirmRevealed, setConfirmRevealed] = useState(false);

  const districtKey = OFFICER_DISTRICT_TO_MANDAL_KEY[form.district] || form.district;
  const mandals = getMandalsForDistrict(districtKey);
  const showsMandal = officerShowsMandal(form.designation);
  const showsDivision = officerShowsDivision(form.designation);
  const isDistrictOther = districtOtherMode || !OFFICER_DISTRICTS.includes(form.district);
  const isMandalOther =
    mandalOtherMode ||
    (form.mandal !== '' && form.mandal !== 'District HQ' && !mandals.includes(form.mandal));

    const resolvedQualification = form.qualification === 'Others' ? form.qualificationOther.trim() : form.qualification;
  const resolvedDivision = form.division.trim();

  // Cooldown countdown timer
  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpCooldown]);

  // Handle Step 1 -> Send OTP via Resend
  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim().replace(/\D/g, '');
    const isAeo = form.designation === 'AEO';
    const assignedCluster = isAeo ? form.assignedCluster.trim() : '';

    if (!fullName || !email || !phone || !form.district || (showsMandal && !form.mandal) || (showsDivision && !resolvedDivision) || (isAeo && !assignedCluster) || !resolvedQualification) {
      setError(t('Please fill in all mandatory fields.', 'దయచేసి అన్ని తప్పనిసరి వివరాలను పూరించండి.'));
      return;
    }

    

    if (!email.includes('@') || !email.includes('.')) {
      setError(t('Please enter a valid official email address.', 'దయచేసి సరైన అధికారిక ఇమెయిల్ చిరునామాను నమోదు చేయండి.'));
      return;
    }

        if (!/^\d{10}$/.test(phone)) {
      setError(t('Please enter a valid 10-digit numerical mobile number.', 'దయచేసి సరైన 10 అంకెల మొబైల్ నంబర్‌ను నమోదు చేయండి.'));
      return;
    }


    setLoading(true);
    try {
      const { data: dupRows, error: dupErr } = await (supabase.rpc as unknown as (
        fn: string,
        args: Record<string, unknown>
      ) => Promise<{ data: Array<{ is_duplicate?: boolean; message?: string }> | { is_duplicate?: boolean; message?: string } | null; error: unknown }>)(
        'check_officer_jurisdiction_duplicate',
        {
          p_district: form.district.trim(),
          p_division: showsDivision ? resolvedDivision : '',
          p_mandal: showsMandal ? form.mandal.trim() : 'District HQ',
          p_designation: form.designation.trim(),
          p_cluster: assignedCluster,
        }
      );
      if (!dupErr) {
        const dup = Array.isArray(dupRows) ? dupRows[0] : dupRows;
        if (dup?.is_duplicate) {
          setLoading(false);
          setError(
            dup.message ||
              t(
                'An officer is already registered for this designation and jurisdiction. Please contact the AGRONIX Administrator.',
                'ఈ హోదా మరియు పరిధికి ఇప్పటికే ఒక అధికారి నమోదు చేయబడ్డారు. దయచేసి AGRONIX నిర్వాహకుడిని సంప్రదించండి.'
              )
          );
          return;
        }
      }
    } catch {
      // Edge function enforces duplicate guard as well
    }

    const res = await ResendOtpService.sendOtp({
      email,
      fullName,
      designation: form.designation,
      purpose: 'registration',
      payload: {
        fullName,
        designation: form.designation,
        qualification: resolvedQualification,
        hrmsId: form.hrmsId.trim(),
        district: form.district,
        mandal: showsMandal ? form.mandal : 'District HQ',
        division: showsDivision ? resolvedDivision : '',
        assignedCluster,
        phone,
      },
    });
    setLoading(false);

    if (!res.success) {
      setError(res.error || t('Failed to send verification code. Please check your email or try again.', 'ధృవీకరణ కోడ్ పంపడంలో విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.'));
      return;
    }

    setStep('otp');
    setOtpCooldown(60);
    // Only show dev OTP in development mode, not in production
    if (res.devOtp && import.meta.env.DEV) {
      setSuccessMessage(
        t(
          `Verification code sent! (Dev Mode Code: ${res.devOtp})`,
          `ధృవీకరణ కోడ్ పంపబడింది! (డెవ్ మోడ్ OTP: ${res.devOtp})`
        )
      );
    } else {
      setSuccessMessage(
        t(
          `A 6-digit verification code has been sent to ${email}. Please check your inbox and spam folder.`,
          `${email} కి 6-అంకెల ధృవీకరణ కోడ్ పంపబడింది. దయచేసి మీ ఇన్బాక్స్ మరియు స్పామ్ ఫోల్డర్ చూడండి.`
        )
      );
    }
  };

  // Handle Step 2 -> Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const token = otp.trim();
    if (!token || token.length < 6) {
      setError(t('Please enter the 6-digit OTP code received in your email.', 'దయచేసి మీ ఇమెయిల్‌లో అందిన 6-అంకెల OTP కోడ్‌ను నమోదు చేయండి.'));
      return;
    }

    setLoading(true);
    const verifyRes = await ResendOtpService.verifyOtp(form.email, token, 'registration');
    setLoading(false);

    if (!verifyRes.success) {
      setError(verifyRes.error || t('Invalid or expired OTP code. Please try again.', 'చెల్లని లేదా గడువు ముగిసిన OTP కోడ్. దయచేసి మళ్ళీ ప్రయత్నించండి.'));
      return;
    }

    // OTP Verified! Advance to Step 3 (Set Password)
    setStep('password');
    setSuccessMessage(t('Email verified successfully! Now create your password.', 'ఇమెయిల్ విజయవంతంగా ధృవీకరించబడింది! ఇప్పుడు మీ పాస్‌వర్డ్‌ను సృష్టించండి.'));
  };

  // Handle Step 3 -> Create Password & Finalize Profile
  const handleSetPasswordAndRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const trimmedPassword = password.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (!trimmedPassword || !isPasswordCompliant(trimmedPassword)) {
      setError(t(passwordPolicyErrorMessage(), 'పాస్‌వర్డ్ కనీసం 8 అక్షరాలు ఉండాలి మరియు పెద్ద అక్షరం, చిన్న అక్షరం, సంఖ్య, చిహ్నం ఉంటాయి.'));
      return;
    }

    if (trimmedPassword !== trimmedConfirm) {
      setError(t('Passwords do not match. Please verify.', 'పాస్‌వర్డ్‌లు సరిపోలడం లేదు. దయచేసి సరిచూసుకోండి.'));
      return;
    }

    setLoading(true);
    const { error: regErr } = await registerOfficer({
      full_name: form.fullName.trim(),
      designation: form.designation.trim(),
      hrms_id: form.hrmsId.trim(),
      qualification: resolvedQualification,
      district: form.district.trim(),
      mandal: showsMandal ? form.mandal.trim() : 'District HQ',
      division: showsDivision ? resolvedDivision : '',
      assigned_cluster: form.designation === 'AEO' ? form.assignedCluster.trim() : '',
      phone: form.phone.trim(),
      email: form.email.trim().toLowerCase(),
      password: trimmedPassword,
      otp: otp.trim(),
    });

    if (regErr) {
      setLoading(false);
      setError(regErr.message);
      return;
    }

    setLoading(false);

    setStep('completed');
    setSuccessMessage(t('Officer profile created and password set successfully!', 'అధికారి ప్రొఫైల్ మరియు పాస్‌వర్డ్ విజయవంతంగా సృష్టించబడ్డాయి!'));
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#eef7f1] via-[#f8fbf9] to-[#edf6f3] py-8 sm:py-12 px-4 sm:px-6 lg:px-8 dark:from-slate-950 dark:via-slate-950 dark:to-emerald-950/30 flex flex-col justify-center transition-colors">
      <div className="mx-auto w-full max-w-xl">
        {/* Navigation & Language Top Bar */}
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-white/90 px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs backdrop-blur-xs transition hover:bg-emerald-50/70 hover:text-emerald-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>{t('Back to Home', 'హోమ్‌కు తిరిగి వెళ్ళండి')}</span>
          </Link>
          <LanguageToggle language={language} onClick={toggleLanguage} tone="solid" />
        </div>

        {/* Main Card with Modern Premium Header Banner */}
        <div className="overflow-hidden rounded-2xl border border-emerald-200/70 bg-white shadow-xl shadow-emerald-950/10 dark:border-emerald-900/50 dark:bg-slate-900 transition-colors">
          {/* Header Banner */}
          <div className="relative overflow-hidden bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-700 p-6 sm:p-7 text-white">
            <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-amber-300/15 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-12 -left-10 h-32 w-32 rounded-full bg-teal-300/15 blur-2xl" />

            <div className="relative flex items-center gap-3.5">
              <div className="inline-flex rounded-xl bg-white/15 p-2.5 backdrop-blur-xs ring-1 ring-white/25 shadow-sm shrink-0">
                <PortalLogo size="md" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-black tracking-wider uppercase text-amber-200 font-[var(--font-stylish)]">
                  {t('Agronix', 'అగ్రోనిక్స్')} &middot; {t('Officer Registration', 'అధికారి నమోదు')}
                </span>
                <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                  {t('Agriculture Officer Sign Up', 'వ్యవసాయ అధికారి నమోదు')}
                </h1>
                <p className="text-xs text-emerald-50/90 mt-0.5 truncate">
                  {t('Registration for Agri Dept Officials.', 'వ్యవసాయ శాఖ అధికారుల నమోదు.')}
                </p>
              </div>
            </div>

            {/* Stepper Progress */}
            <AuthStepper
              steps={[
                t('Details', 'వివరాలు'),
                t('Email OTP', 'ఇమెయిల్ OTP'),
                t('Password', 'పాస్‌వర్డ్'),
              ]}
              currentIndex={stepIndex}
              finished={step === 'completed'}
            />
          </div>

          {/* Form Body */}
          <div className="p-6 sm:p-8">
            {/* Feedback Alerts */}
            {error && (
              <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50/80 p-3.5 text-xs sm:text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200 animate-shake">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                <span className="font-medium leading-relaxed">{error}</span>
              </div>
            )}

            {successMessage && (
              <div role="status" className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 text-xs sm:text-sm text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-200 animate-fadeIn">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                <span className="font-medium leading-relaxed">{successMessage}</span>
              </div>
            )}

            {/* STEP 1: OFFICER DETAILS FORM */}
            {step === 'details' && (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {t('Step 1: Official Profile Details', 'దశ 1: అధికారిక ప్రొఫైల్ వివరాలు')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('Enter your departmental details. We will verify your official email next.', 'మీ శాఖ వివరాలను నమోదు చేయండి. తదుపరి మీ అధికారిక ఇమెయిల్ ధృవీకరించబడుతుంది.')}
                  </p>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Officer Full Name', 'అధికారి పూర్తి పేరు')} *
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        required
                        value={form.fullName}
                        onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                        placeholder={t('e.g. K. Vinay Reddy', 'ఉదా. కె. వినయ్ రెడ్డి')}
                        className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Designation', 'హోదా')} *
                    </label>
                    <select
                      value={form.designation}
                      onChange={(e) => setForm({ ...form, designation: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    >
                      {OFFICER_DESIGNATION_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Qualification', 'అర్హత')} *
                    </label>
                    <select
                      value={form.qualification}
                      onChange={(e) => setForm({ ...form, qualification: e.target.value, qualificationOther: '' })}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    >
                      <option value="">{t('Select qualification', 'అర్హత ఎంచుకోండి')}</option>
                      {QUALIFICATION_OPTIONS.map((q) => (
                        <option key={q.value} value={q.value}>{q.label}</option>
                      ))}
                    </select>
                    {form.qualification === 'Others' && (
                      <input
                        type="text"
                        value={form.qualificationOther}
                        onChange={(e) => setForm({ ...form, qualificationOther: e.target.value })}
                        placeholder={t('Enter qualification', 'అర్హత నమోదు చేయండి')}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Mobile Number', 'మొబైల్ నంబర్')} *
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        pattern="[0-9]{10}"
                        maxLength={10}
                        required
                        value={form.phone}
                        onChange={(e) => {
                          const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 10);
                          setForm({ ...form, phone: digitsOnly });
                        }}
                        placeholder="9949497506"
                        className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* District → Division → Mandal → Email */}
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('District', 'జిల్లా')} *
                    </label>
                    <select
                      value={isDistrictOther ? 'Others' : form.district}
                      onChange={(e) => {
                        const dist = e.target.value;
                        if (dist === 'Others') {
                          setDistrictOtherMode(true);
                          setMandalOtherMode(false);
                          setForm({ ...form, district: '', mandal: '', division: '' });
                          return;
                        }
                        setDistrictOtherMode(false);
                        setMandalOtherMode(false);
                        const distMandals = getMandalsForDistrict(OFFICER_DISTRICT_TO_MANDAL_KEY[dist] || dist);
                        setForm({ ...form, district: dist, mandal: distMandals[0] || '', division: '' });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    >
                      {OFFICER_DISTRICTS.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                      <option value="Others">{t('Others', 'ఇతరులు')}</option>
                    </select>
                    {isDistrictOther && (
                      <input
                        type="text"
                        value={form.district}
                        onChange={(e) => setForm({ ...form, district: e.target.value })}
                        placeholder={t('Enter district name', 'జిల్లా పేరు నమోదు చేయండి')}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    )}
                  </div>

                  {showsDivision && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Division', 'డివిజన్')} *
                    </label>
                    <DivisionPicker
                      key={districtKey}
                      district={districtKey}
                      value={form.division}
                      onChange={(v) => setForm({ ...form, division: v })}
                      selectClassName="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      inputClassName="mt-2 w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      inputPlaceholder="e.g. Asifabad / Bellampalli"
                    />
                  </div>
                  )}

                  {showsMandal && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Mandal / Jurisdiction', 'మండలం / పరిధి')} *
                    </label>
                    <select
                      value={isMandalOther ? 'Others' : form.mandal}
                      onChange={(e) => {
                        const m = e.target.value;
                        if (m === 'Others') {
                          setMandalOtherMode(true);
                          setForm({ ...form, mandal: '' });
                          return;
                        }
                        setMandalOtherMode(false);
                        setForm({ ...form, mandal: m });
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    >
                      {mandals.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                      <option value="District HQ">{t('District HQ', 'జిల్లా కేంద్రం')}</option>
                      <option value="Others">{t('Others', 'ఇతరులు')}</option>
                    </select>
                    {isMandalOther && (
                      <input
                        type="text"
                        value={form.mandal}
                        onChange={(e) => setForm({ ...form, mandal: e.target.value })}
                        placeholder={t('Enter mandal name', 'మండలం పేరు నమోదు చేయండి')}
                        className="mt-2 w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    )}
                  </div>
                  )}

                  {form.designation === 'AEO' && (
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Assigned Cluster', 'కేటాయించిన క్లస్టర్')} *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.assignedCluster}
                      onChange={(e) => setForm({ ...form, assignedCluster: e.target.value })}
                      placeholder={t('e.g. Chintepalli / Cluster-1', 'ఉదా. చింతెపల్లి / క్లస్టర్-1')}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 px-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    />
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {t('Required for AEOs so multiple AEOs in the same mandal map to distinct clusters.', 'ఒకే మండలంలో బహుళ AEOలు వేర్వేరు క్లస్టర్లకు నమోదు కావడానికి అవసరం.')}
                    </p>
                  </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                      {t('Email Address', 'ఇమెయిల్ చిరునామా')} *
                    </label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        inputMode="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="officer@email.com / gmail.com"
                        className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 pl-9 pr-3 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {t('A 6-digit OTP verification code will be sent to this email.', 'ఈ ఇమెయిల్‌కు 6-అంకెల OTP కోడ్ పంపబడుతుంది.')}
                    </p>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 active:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 text-sm font-semibold text-white shadow-xs hover:shadow active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <Send className="h-4 w-4 shrink-0" />}
                  <span>{loading ? t('Sending OTP...', 'OTP పంపుతోంది...') : t('Send Verification OTP & Continue', 'ధృవీకరణ OTP పంపి కొనసాగించండి')}</span>
                </button>

                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
                  <span>{t('Already registered as an Officer?', 'ఇప్పటికే అధికారిగా నమోదు చేసుకున్నారా?')} </span>
                  <Link to="/login" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                    {t('Sign In here →', 'ఇక్కడ లాగిన్ అవ్వండి →')}
                  </Link>
                </div>
              </form>
            )}

            {/* STEP 2: EMAIL OTP VERIFICATION */}
            {step === 'otp' && (
              <form onSubmit={handleVerifyOtp} className="space-y-4 animate-slide-up">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {t('Step 2: Verify Your Official Email', 'దశ 2: మీ అధికారిక ఇమెయిల్‌ను ధృవీకరించండి')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('Enter the 6-digit OTP code sent to your email.', 'మీ ఇమెయిల్‌కు పంపిన 6-అంకెల OTP కోడ్‌ను నమోదు చేయండి.')}
                  </p>
                </div>

                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/80 dark:bg-emerald-950/40 p-4 text-xs">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="font-bold text-emerald-950 dark:text-emerald-100 block text-xs sm:text-sm">
                        {t('OTP Sent', 'OTP పంపబడింది')}
                      </span>
                      <span className="text-slate-700 dark:text-slate-300 mt-1 block">
                        {t('Sent to:', 'పంపబడిన ఇమెయిల్:')} <strong className="text-emerald-900 dark:text-emerald-200 font-bold">{form.email}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setStep('details'); setError(null); }}
                      className="flex items-center gap-1 text-xs font-bold text-emerald-800 dark:text-emerald-200 bg-white dark:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 hover:bg-emerald-50 dark:hover:bg-slate-700 shrink-0"
                    >
                      <ArrowLeft className="h-3 w-3" />
                      <span>{t('Edit Details', 'వివరాలను సవరించండి')}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="signup-otp" className="block text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                    {t('Enter 6-Digit Email OTP', '6-అంకెల ఇమెయిల్ OTP నమోదు చేయండి')} *
                  </label>
                  <OtpInput
                    inputId="signup-otp"
                    value={otp}
                    onChange={setOtp}
                    autoFocus
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t('Please check your inbox or spam folder. The code expires in 10 minutes.', 'దయచేసి మీ ఇన్బాక్స్ లేదా స్పామ్ ఫోల్డర్ చూడండి. కోడ్ 10 నిమిషాల్లో ముగుస్తుంది.')}
                  </p>
                </div>

                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    disabled={otpCooldown > 0 || loading}
                    onClick={() => handleSendOtp()}
                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:text-slate-400 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
                    <span>{otpCooldown > 0 ? `${t('Resend OTP in', 'మళ్లీ పంపు')} ${otpCooldown}s` : t('Resend OTP', 'మళ్లీ OTP పంపండి')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => { setStep('details'); setError(null); }}
                    className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 font-medium"
                  >
                    {t('Change Email Address', 'ఇమెయిల్ మార్చండి')}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.length < 6}
                  className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 active:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 text-sm font-semibold text-white shadow-xs hover:shadow active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <ShieldCheck className="h-4 w-4 shrink-0" />}
                  <span>{loading ? t('Verifying OTP...', 'ధృవీకరిస్తోంది...') : t('Verify Email & Set Password →', 'ఇమెయిల్ ధృవీకరించి పాస్‌వర్డ్ సెట్ చేయండి →')}</span>
                </button>
              </form>
            )}

            {/* STEP 3: CREATE PASSWORD AFTER AUTHENTICATION */}
            {step === 'password' && (
              <form onSubmit={handleSetPasswordAndRegister} className="space-y-4 animate-slide-up">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {t('Step 3: Create Your Officer Password', 'దశ 3: మీ అధికారి పాస్‌వర్డ్‌ను సృష్టించండి')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {t('Your official email is authenticated. Create a secure password to complete your account setup.', 'మీ అధికారిక ఇమెయిల్ ధృవీకరించబడింది. ఖాతా సెటప్‌ను పూర్తి చేయడానికి సురక్షితమైన పాస్‌వర్డ్‌ను సృష్టించండి.')}
                  </p>
                </div>

                {/* Verified Badge Header */}
                <div className="rounded-2xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/80 dark:bg-emerald-950/40 p-3.5 text-xs flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white font-bold">
                    ✓
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-emerald-900 dark:text-emerald-100 truncate">
                      {form.fullName} ({form.designation})
                    </p>
                    <p className="text-slate-600 dark:text-slate-400 text-[11px] truncate">
                      {t('Authenticated Email:', 'ధృవీకరించబడిన ఇమెయిల్:')} <strong className="text-emerald-800 dark:text-emerald-300 font-semibold">{form.email}</strong>
                    </p>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t('Create Password', 'పాస్‌వర్డ్ సృష్టించండి')} *
                  </label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={revealed ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={t('Min 8 chars, e.g. Agri#2026', 'కనీసం 8 అక్షరాలు, ఉదా. Agri#2026')}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 pl-9 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setRevealed(!revealed)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                      {revealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                    {t('Confirm Password', 'పాస్‌వర్డ్‌ను నిర్ధారించండి')} *
                  </label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={confirmRevealed ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={t('Re-enter password', 'పాస్‌వర్డ్‌ను మళ్లీ నమోదు చేయండి')}
                      className="w-full rounded-xl border border-slate-200 bg-white dark:bg-slate-800/80 py-2.5 pl-9 pr-10 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setConfirmRevealed(!confirmRevealed)}
                      aria-label="Toggle confirm password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
                    >
                      {confirmRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {password && confirmPassword && password !== confirmPassword && (
                    <p className="mt-1 text-[11px] font-semibold text-rose-500">
                      {t('Passwords do not match.', 'పాస్‌వర్డ్‌లు సరిపోలడం లేదు.')}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 space-y-1">
                  {PASSWORD_RULES.map((rule) => (
                    <div key={rule.id} className={`flex items-center gap-1.5 ${rule.test(password) ? 'text-emerald-700 dark:text-emerald-400 font-bold' : ''}`}>
                      <span>{rule.test(password) ? '✓' : '•'}</span>
                      <span>{t(rule.labelEn, rule.labelTe)}</span>
                    </div>
                  ))}
                  <div className={`flex items-center gap-1.5 ${password && confirmPassword && password === confirmPassword ? 'text-emerald-700 dark:text-emerald-400 font-bold' : ''}`}>
                    <span>{password && confirmPassword && password === confirmPassword ? '✓' : '•'}</span>
                    <span>{t('Both passwords match', 'రెండు పాస్‌వర్డ్‌లు సరిపోలుతున్నాయి')}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading || !isPasswordCompliant(password) || password !== confirmPassword}
                  className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 active:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 px-4 text-sm font-semibold text-white shadow-xs hover:shadow active:scale-[0.99] transition disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin shrink-0" /> : <UserCheck className="h-4 w-4 shrink-0" />}
                  <span>{loading ? t('Setting Password & Saving...', 'పాస్‌వర్డ్ సెట్ చేస్తోంది...') : t('Set Password & Complete Registration', 'పాస్‌వర్డ్ సెట్ చేసి నమోదు పూర్తి చేయండి')}</span>
                </button>
              </form>
            )}

            {/* STEP 4: SUCCESS & CAN LOGIN CONFIRMATION */}
            {step === 'completed' && (
              <div className="space-y-5 text-center animate-slide-up py-4">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 ring-8 ring-emerald-50 dark:ring-emerald-900/20">
                  <CheckCircle2 className="h-10 w-10" />
                </div>

                <div>
                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    {t('Registration Submitted — Pending Admin Approval', 'నమోదు సమర్పించబడింది — అడ్మిన్ ఆమోదం కోసం వేచి ఉంది')}
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                    {t('Your email is verified and your registration has been queued for AGRONIX Administrator verification. You will be able to sign in once approved.', 'మీ ఇమెయిల్ ధృవీకరించబడింది మరియు మీ నమోదు AGRONIX నిర్వాహకుల ఆమోదం కోసం పంపబడింది. ఆమోదించిన తర్వాత మీరు లాగిన్ అవ్వగలరు.')}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-left text-xs dark:border-slate-800 dark:bg-slate-800/50 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('Officer Name:', 'అధికారి పేరు:')}</span>
                    <strong className="text-slate-900 dark:text-white font-bold">{form.fullName}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('Designation:', 'హోదా:')}</span>
                    <strong className="text-slate-900 dark:text-white font-bold">
                      {form.designation} ({[showsMandal ? form.mandal : '', form.district].filter(Boolean).join(', ')})
                    </strong>
                  </div>
                  {form.designation === 'AEO' && form.assignedCluster && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">{t('Assigned Cluster:', 'కేటాయించిన క్లస్టర్:')}</span>
                      <strong className="text-slate-900 dark:text-white font-bold">{form.assignedCluster}</strong>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('Status:', 'స్థితి:')}</span>
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                      {t('Pending Approval', 'ఆమోదం పెండింగ్')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('Registered Email:', 'నమోదైన ఇమెయిల్:')}</span>
                    <strong className="text-emerald-800 dark:text-emerald-300 font-bold">{form.email}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{t('Password:', 'పాస్‌వర్డ్:')}</span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold">✓ {t('Created & Ready', 'సృష్టించబడింది')}</span>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => navigate('/login')}
                    className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-800 hover:bg-emerald-700 active:bg-emerald-900 dark:bg-emerald-600 dark:hover:bg-emerald-500 py-3 text-xs sm:text-sm font-bold text-white shadow-xs hover:shadow active:scale-[0.99] transition"
                  >
                    <LogIn className="h-4 w-4" />
                    <span>{t('Go to Login Page', 'లాగిన్ పేజీకి వెళ్లండి')}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default OfficerSignUp;

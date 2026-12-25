import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Briefcase,
  Calculator,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileCheck,
  FileText,
  FlaskConical,
  Globe,
  HelpCircle,
  Leaf,
  LogIn,
  MapPin,
  Menu,
  Scale,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  Tractor,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import ShinyText from '../components/ShinyText';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import { OfficialChannelsSidebar } from '../components/OfficialChannelsSidebar';
import { FloatingActions } from '../components/FloatingActions';
import { ScrollToTopButton } from '../components/ScrollToTopButton';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { useAuth } from '../../../shared/context/AuthContext';

const splitGraphemes = (value: string): string[] => {
  const graphemes: string[] = [];
  for (const ch of value) {
    const last = graphemes.length - 1;
    if (last >= 0 && /\p{M}/u.test(ch)) graphemes[last] += ch;
    else graphemes.push(ch);
  }
  return graphemes;
};

/* ───────────────────────────── Static Data ───────────────────────────── */

const STATS = [
  { value: '30+', label: 'Operational Districts', labelTe: 'కార్యాచరణ పరిధిలోని జిల్లాలు', sub: 'Regional Framework', subTe: 'ప్రాంతీయ వ్యవస్థ', icon: Globe },
  { value: '30+', label: 'Digital Modules', labelTe: 'డిజిటల్ మాడ్యూల్స్', sub: 'Integrated System', subTe: 'సమీకృత వ్యవస్థ', icon: Zap },
  { value: '7', label: 'Precision Calculators', labelTe: 'శాస్త్రీయ కాలిక్యులేటర్లు', sub: 'Dosage, Seed, Area & Yield', subTe: 'ఎరువులు, విత్తనాలు & దిగుబడి', icon: Calculator },
  { value: '100%', label: 'Offline Capable', labelTe: 'పూర్తి ఆఫ్‌లైన్ సదుపాయం', sub: 'PWA for Rural Field Areas', subTe: 'గ్రామీణ ప్రాంతాల కోసం PWA', icon: Smartphone },
];

type ModuleHighlight = {
  icon: LucideIcon;
  title: string;
  titleTe: string;
  desc: string;
  descTe: string;
  badge: string;
  badgeTe: string;
  badgeColor: 'emerald' | 'gold';
  route: string;
};

const MODULE_HIGHLIGHTS: ModuleHighlight[] = [
  {
    icon: ClipboardCheck,
    title: 'Statutory Inspection & Compliance',
    titleTe: 'చట్టబద్ధమైన తనిఖీ & అనువర్తనం',
    desc: 'Instant digital inspection for Seed, Fertilizer & Pesticide dealers. Issue stop-sale notices, Form VIII & Form J seizure orders with cloud backup.',
    descTe: 'విత్తన, ఎరువుల & పురుగుమందుల డీలర్ల తనిఖీలు, స్టాప్ సేల్ ఆర్డర్లు, ఫారం VIII & J రికార్డులను నిర్వహించండి.',
    badge: 'Statutory',
    badgeTe: 'చట్టబద్ధం',
    badgeColor: 'emerald',
    route: '/officer-toolkit/inspection-compliance',
  },
  {
    icon: FlaskConical,
    title: 'CIBRC Database',
    titleTe: 'CIBRC సిఫార్సులు',
    desc: 'Exhaustive repository of CIB&RC approved insecticides, fungicides & herbicides with registered crops, target pests, dosages, waiting periods & antidote info.',
    descTe: 'CIB&RC ఆమోదించిన పురుగుమందులు, శిలీంద్రనాశినులు & కలుపు మందుల సాంకేతిక వివరాలు, మోతాదులు.',
    badge: 'Public Reference',
    badgeTe: 'ప్రజా సమాచారం',
    badgeColor: 'gold',
    route: '/officer-toolkit/agrochemicals',
  },
  {
    icon: Calculator,
    title: '7 Precision Farm Calculators',
    titleTe: '7 శాస్త్రీయ వ్యవసాయ కాలిక్యులేటర్లు',
    desc: 'Precision scientific tools for fertilizer dosage (N-P-K), seed rate per acre, plant population spacing, irrigation water requirements, and crop profitability.',
    descTe: 'ఎరువుల సిఫార్సు (N-P-K), విత్తన మోతాదు, మొక్కల సాంద్రత, నీటి తడులు మరియు పంట లాభదాయకతను లెక్కించే శాస్త్రీయ సాధనాలు.',
    badge: 'Free Tools',
    badgeTe: 'ఉచిత సాధనాలు',
    badgeColor: 'emerald',
    route: '/officer-toolkit/farm-calculators',
  },
  {
    icon: Stethoscope,
    title: 'AI Crop Doctor & Diagnostics',
    titleTe: 'AI క్రాప్ డాక్టర్ & నివారణలు',
    desc: 'Diagnostic guides for major crops (Cotton, Paddy, Maize, Pulses, Chilli) identifying insect pests, fungal diseases, and micro-nutrient deficiencies with cures.',
    descTe: 'పత్తి, వరి, మొక్కజొన్న, పప్పుధాన్యాలు, మిరప తదితర పంటల చీడపీడలు, తెగుళ్లు మరియు సూక్ష్మపోషక లోపాల సకాల నిర్ధారణ & నివారణలు.',
    badge: 'Diagnostics',
    badgeTe: 'పంట నిర్ధారణ',
    badgeColor: 'gold',
    route: '/officer-toolkit/crop-doctor',
  },
  {
    icon: Scale,
    title: 'Acts, Orders & Ready Reckoners',
    titleTe: 'చట్టాలు, ఉత్తర్వులు & రెడీ రెకనర్',
    desc: 'Instant legal lookup for Seeds Act 1966, Insecticides Act 1968, Fertilizer regulations, and Essential Commodities Act with section citations.',
    descTe: 'విత్తనాల చట్టం 1966, పురుగుమందుల చట్టం 1968, ఎరువుల నియంత్రణ ఉత్తర్వు (FCO) మరియు నిత్యావసర వస్తువుల చట్టం సెక్షన్-వారీ మార్గదర్శకాలు.',
    badge: 'Legal Ready Reckoner',
    badgeTe: 'చట్టాల గైడ్',
    badgeColor: 'emerald',
    route: '/officer-toolkit/acts-and-orders',
  },
  {
    icon: BookOpen,
    title: 'AI Knowledge Base (RAG)',
    titleTe: 'AI నాలెడ్జ్ బేస్ (RAG)',
    desc: 'Ask questions in natural language and receive grounded answers sourced directly from official circulars, departmental GOs, and crop protection manuals.',
    descTe: 'సహజ భాషలో ప్రశ్నలు అడిగి, అధికారిక సర్క్యులర్లు, ప్రభుత్వ జీవోలు మరియు పంట రక్షణ మార్గదర్శకాల నుండి ఆధారిత సమాధానాలు పొందండి.',
    badge: 'AI Powered',
    badgeTe: 'AI ఆధారితం',
    badgeColor: 'gold',
    route: '/knowledge',
  },
  {
    icon: FileCheck,
    title: 'Smart Sampling & Statutory Forms',
    titleTe: 'స్మార్ట్ శాంప్లింగ్ & చట్టబద్ధ ఫారాలు',
    desc: 'End-to-end statutory sample collection workflow with GPS location tagging, dealer acknowledgement generation, and auto-filled Form P & Form J.',
    descTe: 'GPS లొకేషన్ ట్యాగింగ్‌తో చట్టబద్ధ నమూనా (శాంపిల్) సేకరణ, డీలర్ రసీదులు మరియు ఆటోమేటెడ్ ఫారం P, ఫారం J డిజిటల్ తయారీ.',
    badge: 'Compliance',
    badgeTe: 'నిబంధనల పాలన',
    badgeColor: 'emerald',
    route: '/officer-toolkit/forms-library',
  },
  {
    icon: Database,
    title: 'Unified District Agriculture Registry',
    titleTe: 'సమీకృత జిల్లా వ్యవసాయ రిజిస్ట్రీ',
    desc: 'Integrated databases for authorized input dealers, subsidy machinery allocations, soil health records, and daily officer field tour diaries.',
    descTe: 'అధీకృత ఇన్పుట్ డీలర్లు, సబ్సిడీ వ్యవసాయ యంత్రాలు, నేల ఆరోగ్య కార్డులు మరియు అధికారుల ఫీల్డ్ టూర్ డైరీల సమగ్ర డేటాబేస్.',
    badge: 'Enterprise Hub',
    badgeTe: 'కేంద్ర పోర్టల్',
    badgeColor: 'gold',
    route: '/dealers',
  },
];

const ECOSYSTEM_TABS = [
  {
    id: 'officers',
    label: 'Agriculture Officers',
    labelTe: 'వ్యవసాయ అధికారులు',
    icon: ShieldCheck,
    headline: 'Statutory Authority & High-Speed Field Toolkit',
    headlineTe: 'అధికారుల క్షేత్రస్థాయి చట్టబద్ధ విధులు & సాధనాలు',
    description:
      'Engineered specifically for Mandal Agriculture Officers (MAOs), Assistant Director of Agriculture (ADAs), District Agriculture Officers (DAOs), and Quality Control Inspectors.',
    descriptionTe:
      'మండల వ్యవసాయ అధికారులు (MAO), సహాయ వ్యవసాయ సంచాలకులు (ADA), జిల్లా వ్యవసాయ అధికారులు (DAO) మరియు క్వాలిటీ కంట్రోల్ ఇన్‌స్పెక్టర్ల కోసం ప్రత్యేకంగా రూపొందించబడింది.',
    features: [
      'Digital dealer inspections with instant printable PDF notices',
      'Statutory stop sale orders & seizure tracking under fertilizer regulations',
      'Smart sampling workflow with geo-tagged receipts',
      'Section-by-section ready reckoner for Seed & Insecticide Acts',
      'Daily field tour diary with offline storage & automatic cloud sync',
    ],
    featuresTe: [
      'తక్షణ ప్రింట్ చేయగల PDF నోటీసులతో డిజిటల్ డీలర్ తనిఖీలు',
      'ఎరువుల నియంత్రణ ఉత్తర్వు (FCO) ప్రకారం స్టాప్ సేల్ ఆర్డర్లు & సీజ్ ట్రాకింగ్',
      'జియో-ట్యాగ్డ్ రసీదులతో కూడిన స్మార్ట్ నమూనా (శాంప్లింగ్) సేకరణ',
      'విత్తన & పురుగుమందుల చట్టాల సమగ్ర సెక్షన్-వారీ గైడ్ (రెడీ రెకనర్)',
      'ఆఫ్‌లైన్ స్టోరేజ్ & ఆటో క్లౌడ్ సింక్‌తో రోజువారీ ఫీల్డ్ టూర్ డైరీ',
    ],
  },
  {
    id: 'dealers',
    label: 'Input Dealers & Retailers',
    labelTe: 'డీలర్లు & రిటైలర్లు',
    icon: Users,
    headline: 'Stock Receipts, Compliance & Inventory Transparency',
    headlineTe: 'స్టాక్ రసీదులు, నిబంధనల పాలన & పారదర్శక నిల్వలు',
    description:
      'Dedicated portal for registered seed, fertilizer, and pesticide dealers to monitor supplies, maintain statutory compliance, and streamline documentation.',
    descriptionTe:
      'నమోదిత విత్తన, ఎరువుల మరియు పురుగుమందుల డీలర్ల కోసం ప్రత్యేక పోర్టల్ — సరఫరాల పర్యవేక్షణ, చట్టబద్ధ నిబంధనల పాటింపు మరియు సులభతర రికార్డుల నిర్వహణ.',
    features: [
      'Digital stock verification and receipt acknowledgements',
      'Real-time allocation visibility for subsidized inputs',
      'Instant access to licensing services and renewal forms',
      'Verified chemical safety sheets & expiry tracking',
      'Simplified compliance reporting to district authorities',
    ],
    featuresTe: [
      'డిజిటల్ స్టాక్ ధ్రువీకరణ మరియు రసీదుల ఆమోదం',
      'సబ్సిడీ ఎరువులు మరియు విత్తనాల సరఫరా వివరాల ప్రత్యక్ష వీక్షణ',
      'లైసెన్సింగ్ సేవలు మరియు రెన్యువల్ ఫారాల తక్షణ లభ్యత',
      'రసాయన భద్రతా సూచికలు మరియు గడువు తేదీల (ఎక్స్‌పైరీ) ట్రాకింగ్',
      'జిల్లా అధికారులకు సులభతర చట్టబద్ధ నివేదికల సమర్పణ',
    ],
  },
  {
    id: 'farmers',
    label: 'Farmers & Citizens',
    labelTe: 'రైతులు & పౌరులు',
    icon: Sprout,
    headline: 'Public Diagnostics, Precision Calculators & Grievance Desk',
    headlineTe: 'ఉచిత పంట వ్యాధి నిర్ధారణ, శాస్త్రీయ కాలిక్యులేటర్లు & సమస్యల పరిష్కారం',
    description:
      'Access to precision agricultural tools, diagnostics and grievance support through the portal. Designed for rural farmers to maximize yield and protect crop health.',
    descriptionTe:
      'పోర్టల్ ద్వారా అధునాతన వ్యవసాయ సాధనాలు, శాస్త్రీయ నిర్ధారణలు మరియు సమస్యల పరిష్కార మద్దతు. రైతులు అధిక దిగుబడి సాధించి పంట ఆరోగ్యాన్ని కాపాడుకోవడానికి రూపొందించబడింది.',
    features: [
      'Scientific fertilizer dosage calculator for specific crops & acres',
      'Instant disease diagnostic guide & photo recommendations',
      'Seed rate and plant spacing calculators for ideal crop density',
      'Verified list of licensed agricultural input dealers in the district',
      'Direct grievance lodging for spurious inputs or supply shortages',
    ],
    featuresTe: [
      'వివిధ పంటలు మరియు విస్తీర్ణానికి సరిపోయే శాస్త్రీయ ఎరువుల మోతాదు కాలిక్యులేటర్ (N-P-K)',
      'తక్షణ పంట తెగుళ్లు, వ్యాధుల నిర్ధారణ గైడ్ మరియు ఫోటో సిఫార్సులు',
      'సరైన పంట సాంద్రత కోసం విత్తన మోతాదు మరియు నాటే దూరం కాలిక్యులేటర్లు',
      'జిల్లాలోని లైసెన్స్ పొందిన డీలర్ల ధ్రువీకృత జాబితా',
      'నకిలీ ఉత్పత్తులు లేదా సరఫరా కొరతపై నేరుగా ఫిర్యాదు నమోదు చేసే సదుపాయం',
    ],
  },
];

/* ───────────────────────────── Component ───────────────────────────── */

export function LandingPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();

  // Landing page is light-only: strip the global dark class while mounted
  // and restore the user's theme when navigating away.
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains('dark');
    root.classList.remove('dark');
    return () => {
      if (wasDark) root.classList.add('dark');
    };
  }, []);

  const [activeTab, setActiveTab] = useState<'officers' | 'dealers' | 'farmers'>('officers');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // Scroll-triggered reveal for landing sections & cards
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('.landing-reveal'));
    if (!nodes.length) return;
    if (typeof IntersectionObserver === 'undefined') {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const currentTab = ECOSYSTEM_TABS.find((tab) => tab.id === activeTab) || ECOSYSTEM_TABS[0];

  return (
    <div className="min-h-screen bg-white text-[#17251E]">
      {/* ──────────────────────── Top Bar & Navbar ──────────────────────── */}
      <header className="sticky top-0 z-50 border-b border-[#E2DAC4] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="group flex min-w-0 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 rounded-lg"
          >
            <div className="shrink-0 transition-transform group-hover:scale-105">
              <PortalLogo size="sm" />
            </div>
            <div className="min-w-0">
              <span className="agronix-wordmark block truncate text-base font-extrabold tracking-[0.04em] sm:text-lg">
                {'Agronix'.split('').map((ch, i) => (
                  <span key={i} className={`agronix-letter ${'text-[#14532D]'}`} style={{ animationDelay: `${i * 35}ms` }} aria-hidden="true">{ch}</span>
                ))}
                <span className="sr-only">Agronix</span>
              </span>
              <p className="truncate text-[10px] font-semibold tracking-wide text-[#8F6113]">
                Agriculture Meets Intelligence
              </p>
            </div>
          </button>

          {/* Nav links & actions */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            {/* Animated language toggle */}
            <div
              role="group"
              aria-label={language === 'en' ? 'Swap to Telugu' : 'Swap to English'}
              className="relative flex h-8 items-center rounded-full border border-emerald-700/40 bg-emerald-50 p-0.5 shadow-sm"
            >
              <span
                aria-hidden="true"
                className={`absolute left-0.5 top-0.5 h-7 w-[calc(50%-2px)] rounded-full bg-gradient-to-r from-[#15803D] to-[#166534] shadow-md ring-1 ring-[#D89B18]/50 transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${language === 'te' ? 'translate-x-[calc(100%+0px)]' : 'translate-x-0'}`}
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

            {/* Modern menu button */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? t('Close menu', 'మెనూ మూసివేయండి') : t('Open menu', 'మెనూ తెరవండి')}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-emerald-700 bg-gradient-to-br from-[#15803D] to-[#166534] text-white shadow-md shadow-green-600/25 transition hover:shadow-lg hover:shadow-green-600/35 active:scale-95"
              >
                {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-orientation="vertical"
                  className="absolute right-0 top-full z-50 mt-3 w-80 overflow-hidden rounded-2xl border border-emerald-950/15 bg-white p-2 shadow-2xl shadow-emerald-950/15 transition-all duration-200"
                >
                  {/* Account / Access Section */}
                  <div className="space-y-1">
                    {user ? (
                      <div className="mb-2 rounded-xl bg-emerald-50/80 p-3 border border-emerald-100/80">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-700 text-xs font-bold text-white shadow-sm">
                            {user.email?.charAt(0).toUpperCase() || 'O'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-slate-800">
                              {user.email}
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              {t('Active Session', 'యాక్టివ్ సెషన్')}
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {/* Sign In / Dashboard */}
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); navigate(user ? '/dashboard' : '/login'); }}
                      className="group flex w-full cursor-pointer items-center justify-between rounded-xl p-2.5 text-left transition-colors duration-150 hover:bg-emerald-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-800 ring-1 ring-emerald-600/20 transition-all duration-150 group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600">
                          <LogIn className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-slate-800 transition-colors group-hover:text-emerald-900">
                            {user ? t('Go to Dashboard', 'డ్యాష్‌బోర్డ్‌కి వెళ్లండి') : t('Sign In', 'లాగిన్')}
                          </span>
                          <span className="block text-[11px] font-medium text-slate-500">
                            {user ? t('Open officer workspace', 'అధికారి వర్క్‌స్పేస్') : t('Officer or Dealer login', 'అధికారి లేదా డీలర్ లాగిన్')}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </button>

                    {/* Register as Officer (when not logged in) */}
                    {!user && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setMenuOpen(false); navigate('/register'); }}
                        className="group flex w-full cursor-pointer items-center justify-between rounded-xl p-2.5 text-left transition-colors duration-150 hover:bg-emerald-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100/70 text-emerald-800 ring-1 ring-emerald-600/20 transition-all duration-150 group-hover:bg-emerald-600 group-hover:text-white group-hover:ring-emerald-600">
                            <UserPlus className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-bold text-slate-800 transition-colors group-hover:text-emerald-900">
                              {t('Register as Officer', 'అధికారి నమోదు')}
                            </span>
                            <span className="block text-[11px] font-medium text-slate-500">
                              {t('New officer registration', 'కొత్త అధికారి ఖాతా నమోదు')}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                      </button>
                    )}
                  </div>

                  {/* Section Divider */}
                  <div className="my-2 border-t border-slate-100" />

                  {/* Navigation & Help Links */}
                  <div className="space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' }); }}
                      className="group flex w-full cursor-pointer items-center justify-between rounded-xl p-2.5 text-left transition-colors duration-150 hover:bg-emerald-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-all duration-150 group-hover:bg-emerald-100 group-hover:text-emerald-800">
                          <Sparkles className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-slate-800 transition-colors group-hover:text-emerald-900">
                            {t('Features & Tools', 'ఫీచర్లు & సాధనాలు')}
                          </span>
                          <span className="block text-[11px] font-medium text-slate-500">
                            {t('All modules & inspection hub', 'అన్ని మాడ్యూల్‌లు & సాధనాలు')}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setMenuOpen(false); document.getElementById('help')?.scrollIntoView({ behavior: 'smooth' }); }}
                      className="group flex w-full cursor-pointer items-center justify-between rounded-xl p-2.5 text-left transition-colors duration-150 hover:bg-emerald-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-all duration-150 group-hover:bg-emerald-100 group-hover:text-emerald-800">
                          <HelpCircle className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-slate-800 transition-colors group-hover:text-emerald-900">
                            {t('Help & FAQs', 'సహాయం & గైడ్‌లు')}
                          </span>
                          <span className="block text-[11px] font-medium text-slate-500">
                            {t('Step-by-step guides & answers', 'గైడ్‌లు & ప్రశ్నలు')}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </button>

                    <a
                      href="https://wa.me/918308487046"
                      target="_blank"
                      rel="noopener noreferrer"
                      role="menuitem"
                      onClick={() => setMenuOpen(false)}
                      className="group flex w-full cursor-pointer items-center justify-between rounded-xl p-2.5 text-left transition-colors duration-150 hover:bg-emerald-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 transition-all duration-150 group-hover:bg-emerald-100 group-hover:text-emerald-800">
                          <Smartphone className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <span className="block text-sm font-bold text-slate-800 transition-colors group-hover:text-emerald-900">
                            {t('WhatsApp Helpdesk', 'వాట్సాప్ హెల్ప్‌డెస్క్')}
                          </span>
                          <span className="block text-[11px] font-medium text-slate-500">
                            {t('Direct officer assistance', 'అధికారుల ప్రత్యక్ష సహాయం')}
                          </span>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-emerald-700" />
                    </a>
                  </div>

                  {/* Refined Footer */}
                  <div className="mt-2 -mx-2 -mb-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 rounded-b-2xl flex items-center justify-center">
                    <div className="flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                      <span className="text-[10px] font-bold tracking-wider text-slate-700">AGRONIX</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main>
      {/* ──────────────────────── Hero Section ──────────────────────── */}
      <section className="relative overflow-hidden border-b border-[#E2DAC4] bg-transparent text-[#17251E]">
        {/* Crop-drill rows + soft field light */}
        <div className="landing-float-slow pointer-events-none absolute -right-24 top-0 h-96 w-96 rounded-full bg-emerald-700/10 blur-3xl" />
        <div className="landing-float-slow pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-[#D89B18]/10 blur-3xl" style={{ animationDelay: '2.5s' }} />

        <div className="relative mx-auto max-w-7xl px-4 pb-14 pt-10 sm:px-6 sm:pb-16 sm:pt-14 lg:px-8 lg:pb-20 lg:pt-16">
          <div className="grid items-start gap-10 lg:grid-cols-12">
            {/* Left Column: Headlines & CTA */}
            <div className="space-y-6 lg:col-span-7">
              <h1 className={`landing-fade-up font-[var(--font-stylish)] text-3xl font-extrabold sm:text-4xl md:text-5xl ${language === 'te' ? 'leading-[1.45] tracking-normal' : 'leading-[1.08] tracking-tight'}`}>
                {t('Empowering Agriculture Through', 'వ్యవసాయానికి ఆధునిక సాంకేతికత')}
                <br />
                <ShinyText
                  text={t('Digital Intelligence & Enforcement', 'డిజిటల్ సాధనాలు & చట్టబద్ధ పర్యవేక్షణ')}
                  color="#15803D"
                  shineColor="#D89B18"
                  speed={5}
                  shineWidth={60}
                  trigger="view"
                />
              </h1>

              <p className="landing-fade-up max-w-2xl text-sm leading-relaxed text-justify text-[#3E4A42] sm:text-base" style={{ animationDelay: '90ms' }}>
                {t(
                  'A high-performance platform uniting Agriculture Officers, authorized Input Dealers, and Farmers. From statutory inspections (Seeds, Fertilizers, Insecticides) to precision farm calculators and AI diagnostic advisory — built to work 100% offline in the field.',
                  'వ్యవసాయ అధికారులు, అధీకృత డీలర్లు మరియు రైతులకు అనుసంధాన వేదిక. చట్టబద్ధ తనిఖీలు (విత్తనాలు, ఎరువులు, పురుగుమందులు), శాస్త్రీయ కాలిక్యులేటర్లు మరియు AI పంట సలహాలతో — క్షేత్రస్థాయిలో 100% ఆఫ్‌లైన్‌లో పనిచేసేలా రూపొందించబడింది.'
                )}
              </p>

              {/* Action Buttons */}
              <div className="landing-fade-up flex flex-wrap items-center gap-3 pt-2" style={{ animationDelay: '180ms' }}>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/login')}
                  className="group inline-flex cursor-pointer items-center gap-2.5 rounded-lg bg-emerald-700 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-950/15 transition hover:bg-emerald-800 active:scale-[0.98]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{user ? t('Go to Dashboard', 'డ్యాష్‌బోర్డ్‌కి వెళ్లండి') : t('Officer & Dealer Login', 'అధికారి & డీలర్ లాగిన్')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/officer-toolkit/farm-calculators')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-700/30 bg-transparent px-6 py-3.5 text-sm font-bold text-[#15803D] transition hover:border-emerald-700 hover:bg-emerald-100 active:scale-[0.98]"
                >
                  <Calculator className="h-4 w-4" />
                  <span>{t('Try Free Calculators', 'ఉచిత కాలిక్యులేటర్లు')}</span>
                </button>
              </div>

              {/* Badges / Trust points */}
              <div className="landing-fade-up flex flex-wrap items-center gap-x-4 gap-y-2 pt-4 text-xs font-semibold text-[#4A5A50]" style={{ animationDelay: '260ms' }}>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <span>{t('FCO 1985, Seeds Act 1966, Insecticide Act 1968 Ready', 'FCO 1985, విత్తనాల చట్టం 1966, పురుగుమందుల చట్టం 1968 నిబంధనలు')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <span>{t('Zero-Loss Offline Sync', 'పూర్తి ఆఫ్‌లైన్ వర్కింగ్ & ఆటో సింక్')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <span>{t('English & Telugu Support', 'తెలుగు & ఇంగ్లీష్ ద్విభాషా సదుపాయం')}</span>
                </div>
              </div>
            </div>

            {/* Right Column: Officer Registration + Specimen notice */}
            <div className="space-y-5 lg:col-span-5">
              <div className="landing-fade-up rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-5 shadow-sm transition-shadow duration-300 hover:shadow-md" style={{ animationDelay: '140ms' }}>
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-[#166534] ring-1 ring-[#E2DAC4]">
                    <UserCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-[#17251E]">{t('Officer Registration', 'అధికారి నమోదు')}</h2>
                    <p className="truncate text-[11px] font-semibold text-[#5A6B60]">
                      {t('DAO · ADA · MAO · AEO — verified email access', 'DAO · ADA · MAO · AEO — ధ్రువీకరించిన ఇమెయిల్')}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-justify text-[#3E4A42] sm:text-sm">
                  {t(
                    'Register as an Agriculture Officer for statutory inspection tools, forms, notices, dealer stock reconciliation, and offline field sync.',
                    'చట్టబద్ధ తనిఖీ సాధనాలు, ఫారాలు, నోటీసులు, డీలర్ స్టాక్ సమన్వయం మరియు ఆఫ్‌లైన్ ఫీల్డ్ సింక్ సేవల కోసం వ్యవసాయ అధికారిగా నమోదు చేసుకోండి.'
                  )}
                </p>

                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="group mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-3 text-sm font-bold text-white shadow-md transition hover:bg-emerald-800 active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{t('Register as Agriculture Officer', 'వ్యవసాయ అధికారిగా నమోదు చేసుకోండి')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Specimen statutory notice — the artifact Agronix generates */}
              <div className="landing-notice-in relative -rotate-1 rounded-md border border-[#C9BFA3] bg-emerald-50 p-5 shadow-[0_20px_45px_-20px_rgba(23,37,30,0.4)] transition-all duration-300 hover:rotate-0 hover:-translate-y-1 hover:shadow-[0_24px_50px_-18px_rgba(23,37,30,0.45)]">
                <div className="flex items-start justify-between gap-3 border-b border-[#E2DAC4] pb-3">
                  <div>
                    <p className="font-[var(--font-stylish)] text-sm font-extrabold tracking-wide text-[#17251E]">
                      {t('STOP SALE NOTICE', 'స్టాప్ సేల్ నోటీసు')}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-[#5A6B60]">
                      {t('Under Fertilizer (Control) Order, 1985', 'ఎరువుల (నియంత్రణ) ఉత్తర్వు, 1985 ప్రకారం')}
                    </p>
                  </div>
                  <span className="rounded-sm border border-[#B3261E]/40 px-1.5 py-0.5 text-[9px] font-black tracking-widest text-[#B3261E]">
                    {t('SPECIMEN', 'నమూనా')}
                  </span>
                </div>

                <dl className="mt-3 space-y-1.5 text-[11px] leading-snug">
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 font-bold text-[#17251E]">{t('Notice No.', 'నోటీసు నం.')}</dt>
                    <dd className="font-semibold text-[#3E4A42]">FCO/TSK/2026/0147 · 28-11-2026</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 font-bold text-[#17251E]">{t('Dealer', 'డీలర్')}</dt>
                    <dd className="font-semibold text-[#3E4A42]">{t('Sri Laxmi Fertilizers, Tiryani', 'శ్రీ లక్ష్మీ ఫెర్టిలైజర్స్, తిర్యాణి')}</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 font-bold text-[#17251E]">{t('Licence', 'లైసెన్స్')}</dt>
                    <dd className="font-semibold text-[#3E4A42]">FL/1183/2025</dd>
                  </div>
                  <div className="flex gap-2">
                    <dt className="w-24 shrink-0 font-bold text-[#17251E]">{t('Grounds', 'కారణం')}</dt>
                    <dd className="font-semibold text-[#3E4A42]">
                      {t('Sample found below prescribed nutrient standard', 'నమూనా నిర్ధారిత పోషక స్థాయికంటే తక్కువగా కనుగొనబడింది')}
                    </dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-dashed border-[#C9BFA3] pt-3">
                  <p className="text-[10px] font-semibold text-[#5A6B60]">
                    {t('Issued by: Mandal Agriculture Officer, Tiryani Mandal', 'జారీ agência: మండల వ్యవసాయ అధికారి, తిర్యాణి మండలం')}
                  </p>
                  <div className="mt-4 flex items-end justify-between">
                    <p className="font-[var(--font-stylish)] text-[10px] font-bold italic text-[#8F6113]">{t('Agronix', 'అగ్రోనిక్స్')}</p>
                    <div className="border-t border-[#17251E]/40 px-6 pt-1 text-center text-[9px] font-bold text-[#5A6B60]">
                      {t('Signature of Issuing Officer', 'జారీ చేసే అధికారి సంతకం')}
                    </div>
                  </div>
                </div>
              </div>
              <p className="px-1 text-[11px] leading-relaxed text-[#5A6B60]">
                {t(
                  'Every notice Agronix generates arrives pre-filled — dealer licence, batch and Act section — ready to print or share.',
                  'AGRONIX రూపొందించే ప్రతి నోటీసు ముందుగా పూరించబడి ఉంటుంది — డీలర్ లైసెన్స్, బ్యాచ్ మరియు చట్ట సెక్షన్ — ముద్రించడానికి లేదా పంచుకోవడానికి సిద్ధం.'
                )}
              </p>


            </div>

          </div>
        </div>
      </section>

      {/* ──────────────── Stats Band — separate cards ──────────────── */}
      <section className="border-b border-[#E2DAC4] bg-emerald-50">
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {STATS.map((s, idx) => (
              <div
                key={s.label}
                className="landing-reveal rounded-xl border border-[#E2DAC4] bg-emerald-50 px-5 py-6 text-center shadow-sm transition duration-300 hover:-translate-y-1 hover:border-emerald-700/40 hover:shadow-md"
                style={{ transitionDelay: `${idx * 65}ms` }}
              >
                <dd className="font-[var(--font-stylish)] text-3xl font-extrabold tracking-tight text-[#166534] sm:text-4xl">
                  <ShinyText text={s.value} color="#15803D" shineColor="#D89B18" speed={3} shineWidth={60} trigger="view" />
                </dd>
                <dt className="mt-1.5 text-xs font-bold text-[#3E4A42]">
                  {language === 'te' ? s.labelTe : s.label}
                </dt>
                <dd className={`text-[11px] font-semibold text-[#8F6113] ${language === 'te' ? 'leading-normal' : ''}`}>
                  {language === 'te' ? s.subTe : s.sub}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ──────────────── Ecosystem Tabs ──────────────── */}
      {/* ──────────────── Who Is Agronix For (Interactive 3-Pillar Ecosystem) ──────────────── */}
      <section className="border-b border-[#E2DAC4] bg-emerald-100 py-12 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/20 bg-emerald-100 px-3 py-1 text-xs font-bold text-[#166534]">
              <Users className="h-3.5 w-3.5" />
              {t('Stakeholder Ecosystem', 'భాగస్వామ్య వ్యవస్థ')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#17251E] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('One Platform Built for Three Core Communities', 'ఒకే పోర్టల్ — ముగ్గురు కీలక భాగస్వాములకు')}
            </h2>
            <p className="mt-2 text-sm text-[#3E4A42]">
              {t('Seamlessly bridging agricultural administration, input retail, and field-level farming.', 'వ్యవసాయ పాలన, డీలర్ నెట్‌వర్క్ మరియు రైతు సేవల అనుసంధానం.')}
            </p>
          </div>

          {/* Tab selector */}
          <div className="mt-10 flex justify-center">
            <div className="inline-flex max-w-full overflow-x-auto rounded-full border border-[#E2DAC4] bg-emerald-100 p-1">
              {ECOSYSTEM_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as 'officers' | 'dealers' | 'farmers')}
                    aria-pressed={isActive}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold transition sm:text-sm ${
                      isActive
                        ? 'bg-emerald-700 text-white shadow-sm'
                        : 'text-[#5A6B60] hover:text-[#17251E]'
                    }`}
                  >
                    <tab.icon className="h-4 w-4" />
                    <span>{language === 'te' ? tab.labelTe : tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Tab Showcase Card */}
          <div key={activeTab} className="landing-tab-enter mt-8 overflow-hidden rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-6 shadow-sm sm:p-10">
            <div className="grid items-center gap-8 md:grid-cols-12">
              <div className="space-y-4 md:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-emerald-800/20 bg-emerald-100 px-3 py-1 text-xs font-bold text-[#166534]">
                  <currentTab.icon className="h-4 w-4" />
                  <span>{language === 'te' ? currentTab.labelTe : currentTab.label}</span>
                </div>
                <h3 className={`font-[var(--font-stylish)] text-xl font-extrabold text-[#17251E] sm:text-2xl ${language === 'te' ? 'leading-[1.45] tracking-normal' : ''}`}>
                  <ShinyText
                    text={language === 'te' ? currentTab.headlineTe : currentTab.headline}
                    color="#15803D"
                    shineColor="#D89B18"
                    speed={4}
                    shineWidth={45}
                    trigger="view"
                  />
                </h3>
                <p className="text-sm leading-relaxed text-justify text-[#3E4A42]">
                  {language === 'te' ? currentTab.descriptionTe : currentTab.description}
                </p>

                <ul className="space-y-2.5 border-t border-[#E2DAC4] pt-4">
                  {(language === 'te' ? currentTab.featuresTe : currentTab.features).map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-xs font-semibold text-[#2A382F] sm:text-sm">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Graphical preview badge */}
              <div className="flex justify-center md:col-span-5">
                <div className="w-full max-w-sm rounded-xl border border-[#E2DAC4] bg-emerald-50 p-6">
                  <div className="mb-4 flex items-center justify-between gap-2 border-b border-[#E2DAC4] pb-3">
                    <span className="truncate text-xs font-extrabold text-[#166534]">
                      {activeTab === 'officers'
                        ? t('MAO / ADA Desk', 'MAO / ADA డెస్క్')
                        : activeTab === 'dealers'
                        ? t('Stock & Allocation', 'స్టాక్ & కేటాయింపులు')
                        : t('Farmer Advisory', 'రైతు సలహా కేంద్రం')}
                    </span>
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-lg border border-[#E2DAC4]/70 bg-emerald-50 p-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-emerald-100 text-[#166534]">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#17251E]">
                          {activeTab === 'officers'
                            ? t('Form VIII (Sampling Notice)', 'ఫారం VIII (శాంప్లింగ్ నోటీసు)')
                            : activeTab === 'dealers'
                            ? t('Dealer Quota Receipt #2026', 'డీలర్ కోటా రసీదు #2026')
                            : t('Crop Diagnostic: Cotton BG-II', 'పంట నిర్ధారణ: పత్తి BG-II')}
                        </p>
                        <p className="truncate text-[10px] text-[#8F6113]">{t('Kumurambheem Asifabad', 'కొమరం భీమ్ ఆసిఫాబాద్')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-[#E2DAC4]/70 bg-emerald-50 p-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#F3E7C8] text-[#6D4A12]">
                        <Calculator className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#17251E]">
                          {activeTab === 'officers'
                            ? t('Stop Sale Order Generator', 'స్టాప్ సేల్ ఆర్డర్ జెనరేటర్')
                            : activeTab === 'dealers'
                            ? t('Fertilizer POS Reconciliation', 'ఎరువుల POS రికార్డుల సరిపోలిక')
                            : t('Optimal N-P-K & Micronutrient Dosing', 'ఖచ్చితమైన N-P-K & పోషకాల మోతాదు')}
                        </p>
                        <p className="truncate text-[10px] text-[#8F6113]">{t('Verified Fertilizer Spec', 'ధ్రువీకృత ఎరువుల ప్రమాణాలు')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-[#E2DAC4]/70 bg-emerald-50 p-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#E7EFE7] text-[#166534]">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-[#17251E]">
                          {activeTab === 'officers'
                            ? t('Enforcement Tracker & Case Log', 'ఎన్‌ఫోర్స్‌మెంట్ ట్రాకర్ & కేసుల రికార్డు')
                            : activeTab === 'dealers'
                            ? t('License Renewal Status: Active', 'లైసెన్స్ రెన్యువల్ స్థితి: యాక్టివ్')
                            : t('Official Officer Directory Support', 'అధికారుల సంప్రదింపుల మద్దతు')}
                        </p>
                        <p className="truncate text-[10px] text-[#8F6113]">{t('Statutory Standard', 'చట్టబద్ధ నిబంధనల ప్రమాణం')}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── Core Capabilities & Modules Grid ──────────────── */}
      <section id="features" className="scroll-mt-20 bg-transparent py-12 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D89B18]/40 bg-[#F3E7C8] px-3 py-1 text-xs font-bold text-[#6D4A12]">
              <Sparkles className="h-3.5 w-3.5" />
              {t('Full System Capabilities', 'సమగ్ర మాడ్యూల్స్')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#17251E] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('A Modern Toolkit Built Around Field Reality', 'క్షేత్రస్థాయి అవసరాలకు తగిన సాధనాలు')}
            </h2>
            <p className="mt-2 text-sm text-[#3E4A42]">
              {t('Engineered without bloated fluff — every module directly serves statutory compliance or agricultural productivity.', 'ఎటువంటి అనవసరపు హంగులు లేకుండా, వాస్తవ అవసరాల కోసమే రూపొందించబడింది.')}
            </p>
          </div>

          <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {MODULE_HIGHLIGHTS.map((mod, idx) => (
              <div
                key={mod.title}
                className="landing-reveal group flex h-full flex-col rounded-xl border border-[#E2DAC4] bg-emerald-50 p-5 shadow-sm transition duration-300 hover:-translate-y-1 hover:border-[#24A85C]/45 hover:shadow-lg"
                style={{ transitionDelay: `${(idx % 4) * 65}ms` }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
                      mod.badgeColor === 'gold'
                        ? 'bg-[#F3E7C8] text-[#6D4A12]'
                        : 'bg-[#E7EFE7] text-[#166534]'
                    }`}
                  >
                    <mod.icon className="h-5 w-5" />
                  </div>
                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold ${
                      mod.badgeColor === 'gold'
                        ? 'border-[#D89B18]/50 bg-[#F3E7C8] text-[#6D4A12]'
                        : 'border-emerald-800/25 bg-[#E7EFE7] text-[#166534]'
                    }`}
                  >
                    {language === 'te' && mod.badgeTe ? mod.badgeTe : mod.badge}
                  </span>
                </div>

                <h3 className={`mt-4 font-[var(--font-stylish)] text-base font-extrabold leading-snug text-[#17251E] ${language === 'te' ? 'leading-[1.55] tracking-normal' : ''}`}>
                  {language === 'te' ? mod.titleTe : mod.title}
                </h3>
                <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-justify text-[#3E4A42]">
                  {language === 'te' ? mod.descTe : mod.desc}
                </p>

                <div className="mt-auto border-t border-[#E2DAC4] pt-3">
                  <button
                    type="button"
                    onClick={() => navigate(user ? mod.route : '/login')}
                    className="flex w-full cursor-pointer items-center justify-between text-xs font-bold text-[#166534] transition hover:text-[#15803D]"
                  >
                    <span>{t('Open Module', 'మాడ్యూల్ తెరవండి')}</span>
                    <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ──────────────── Direct Grievance & Public Helpdesk ──────────────── */}
      <section id="help" className="scroll-mt-20 border-t border-[#E2DAC4] bg-emerald-100 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-8 text-[#17251E] shadow-sm sm:p-12">
            <div className="relative grid items-center gap-8 md:grid-cols-12">
              <div className="space-y-3 md:col-span-8">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#D89B18]/40 bg-[#F3E7C8] px-3 py-1 text-xs font-bold text-[#6D4A12]">
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{t('Farmer Grievance & Assistance', 'రైతు సమస్యల పరిష్కారం & సహాయం')}</span>
                </div>
                <h3 className={`font-[var(--font-stylish)] text-2xl font-extrabold sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'} text-[#17251E]`}>
                  {t('Facing Fertilizer Shortages or Seed Quality Issues?', 'ఎరువుల కొరత లేదా నాణ్యత సమస్యలు ఎదుర్కొంటున్నారా?')}
                </h3>
                <p className="max-w-2xl text-xs text-justify text-[#3E4A42] sm:text-sm">
                  {t(
                    'Farmers can file instant grievances directly with the Agriculture Officer. Our enforcement team verifies dealer stocks, investigates quality complaints, and enforces statutory consumer protections.',
                    'రైతులు తమ సమస్యలను నేరుగా వ్యవసాయ అధికారులకు తెలియజేయవచ్చు. మా తనిఖీ బృందం డీలర్ స్టాక్‌ను తనిఖీ చేసి, నాణ్యతా లోపాలపై విచారణ జరిపి రైతులకు చట్టబద్ధ రక్షణ కల్పిస్తుంది.'
                  )}
                </p>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row md:col-span-4 md:flex-col">
                <button
                  type="button"
                  onClick={() => navigate(user ? '/officer-toolkit/officer-contacts' : '/login')}
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-700 px-6 py-3.5 text-xs font-bold text-white transition hover:bg-emerald-800 active:scale-[0.98] sm:text-sm"
                >
                  <UserCheck className="h-4 w-4 text-[#F0C85A]" />
                  <span>{t('View Agriculture Officers Directory', 'వ్యవసాయ అధికారుల డైరెక్టరీ')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── About the Developer ──────────────── */}
      <section className="bg-emerald-50 py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-800/20 bg-emerald-100 px-3 py-1 text-xs font-bold text-[#166534]">
              <Sparkles className="h-3.5 w-3.5" />
              {t('The Visionary', 'ఆవిష్కర్త')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#17251E] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('About the Developer', 'డెవలపర్ గురించి')}
            </h2>
            <p className="mt-2 text-sm text-[#3E4A42]">
              {t('Bridging agricultural science with modern digital innovation', 'వ్యవసాయ శాస్త్రం & ఆధునిక డిజిటల్ నవీకరణకు అనుసంధానం')}
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-12">
            {/* Left Column: Profile Overview */}
            <div className="space-y-6 lg:col-span-5">
              {/* Profile Card */}
              <div className="overflow-hidden rounded-2xl border border-[#E2DAC4] bg-gradient-to-br from-[#DCFCE7] via-[#F0FDF4]/60 to-[#F0FDF4]/30 p-6 sm:p-8">
                <div className="flex items-start gap-4">
                  <div className="shrink-0">
                    <img
                      src="/images/developer-profile.webp"
                      alt="K. Vinay Reddy"
                      width={80}
                      height={80}
                      loading="lazy"
                      decoding="async"
                      className="h-20 w-20 rounded-xl object-cover shadow-md ring-4 ring-[#FFFDF6]"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-[var(--font-stylish)] text-lg font-extrabold text-[#166534]">
                      K. Vinay Reddy, M.Sc. (Ag)
                    </h3>
                    <p className="mt-1 text-sm font-bold text-[#8F6113]">
                      {t('Founder & Developer – AGRONIX', 'వ్యవస్థాపకుడు & డెవలపర్ – అగ్రోనిక్స్')}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-800/20 bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-[#166534]">
                        <Leaf className="h-3 w-3" />
                        {t('Agricultural Professional', 'వ్యవసాయ నిపుణుడు')}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#D89B18]/40 bg-[#F3E7C8] px-2 py-0.5 text-[10px] font-bold text-[#6D4A12]">
                        <Zap className="h-3 w-3" />
                        {t('Technology Enthusiast', 'సాంకేతిక ప్రియుడు')}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-justify text-[#3E4A42] sm:text-sm">
                  {t(
                    'An agricultural science professional, researcher, government agricultural officer, and technology enthusiast with a multidisciplinary background spanning agricultural sciences, plant breeding, research, fertilizer marketing, agricultural administration, and digital application development.',
                    'వ్యవసాయ శాస్త్ర నిపుణుడు, పరిశోధకుడు, ప్రభుత్వ వ్యవసాయ అధికారి మరియు సాంకేతిక ప్రియుడు — వ్యవసాయ శాస్త్రం, మొక్కల పెంపకం, పరిశోధన, ఎరువుల మార్కెటింగ్, వ్యవసాయ పాలన మరియు డిజిటల్ అప్లికేషన్ డెవలప్‌మెంట్‌లో బహుళ నైపుణ్యం.'
                  )}
                </p>

                <div className="mt-4 flex items-center gap-2 text-xs font-semibold text-[#5A6B60]">
                  <MapPin className="h-3.5 w-3.5 text-[#16A34A]" />
                  <span>{t('Mandal Agriculture Officer, Tiryani, Kumurambheem Asifabad District, Telangana', 'మండల వ్యవసాయ అధికారి, తిర్యాణి, కొమరం భీమ్ ఆసిఫాబాద్ జిల్లా, తెలంగాణ')}</span>
                </div>
              </div>

              {/* Philosophy Card */}
              <div className="rounded-2xl border border-[#E2DAC4] bg-emerald-100 p-5">
                <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#17251E]">
                  {t('Professional Philosophy', 'వృత్తిపరమైన దృక్పథం')}
                </h4>
                <p className="mt-2 text-xs leading-relaxed text-justify text-[#3E4A42]">
                  {t(
                    'Technology should solve real problems encountered in everyday agricultural work. Digital tools should be easy to understand, accessible, and convenient to use. Applications should prioritize accuracy, data integrity, security, and consistent performance.',
                    'సాంకేతికత రోజువారీ వ్యవసాయ క్షేత్రస్థాయి సమస్యలను పరిష్కరించాలి. డిజిటల్ సాధనాలు సులభంగా అర్థమయ్యేలా, అందరికీ అందుబాటులో ఉండేలా ఉండాలి. అప్లికేషన్లు ఖచ్చితత్వం, డేటా సమగ్రత, భద్రత మరియు స్థిరమైన పనితీరుకు అత్యున్నత ప్రాధాన్యత ఇవ్వాలి.'
                  )}
                </p>
              </div>
            </div>

            {/* Right Column: Journey Timeline */}
            <div className="lg:col-span-7">
              <div className="space-y-6">
                {/* Academic Journey */}
                <div className="rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-[#24A85C]">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#17251E]">
                      {t('Academic Journey', 'విద్యా ప్రస్థానం')}
                    </h4>
                  </div>
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17251E]">
                          {t('Bachelor of Science in Agriculture (B.Sc. Agriculture)', 'బ్యాచిలర్ ఆఫ్ సైన్స్ ఇన్ అగ్రికల్చర్')}
                        </p>
                        <p className="text-[10px] text-[#5A6B60]">
                          {t(
                            'Dr. Balasaheb Sawant Konkan Krishi Vidyapeeth — First Class with Distinction',
                            'డా. బాలాసాహెబ్ సావంత్ కొంకణ్ కృషి విద్యాపీఠం — ఫస్ట్ క్లాస్ విత్ డిస్టింక్షన్'
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#D89B18]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17251E]">
                          {t('Master of Science in Agriculture — Genetics & Plant Breeding', 'మాస్టర్ ఆఫ్ సైన్స్ ఇన్ అగ్రికల్చర్ — జెనెటిక్స్ & ప్లాంట్ బ్రీడింగ్')}
                        </p>
                        <p className="text-[10px] text-[#5A6B60]">
                          {t(
                            'Professor Jayashankar Telangana Agricultural University (PJTSAU) — ICAR NET Qualified, AIR 41',
                            'ప్రొఫెసర్ జయశంకర్ తెలంగాణ వ్యవసాయ విశ్వవిద్యాలయం (PJTSAU) — ICAR NET అర్హత, AIR 41'
                          )}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Career Timeline */}
                <div className="rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F3E7C8] text-[#D89B18]">
                      <Briefcase className="h-4 w-4" />
                    </div>
                    <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#17251E]">
                      {t('Professional Experience', 'వృత్తి అనుభవం')}
                    </h4>
                  </div>
                  <div className="space-y-3">
                    <div className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17251E]">
                          {t('ICAR – Indian Institute of Maize Research (IIMR)', 'ICAR – భారతీయ మొక్కజొన్న పరిశోధనా సంస్థ (IIMR)')}
                        </p>
                        <p className="text-[10px] text-[#5A6B60]">
                          {t('One Year — Maize Research & Crop Improvement', 'ఒక సంవత్సరం — మొక్కజొన్న పరిశోధన & పంట మెరుగుదల')}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#2563EB]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17251E]">
                          {t('National Fertilizers Limited (NFL)', 'నేషనల్ ఫెర్టిలైజర్స్ లిమిటెడ్ (NFL)')}
                        </p>
                        <p className="text-[10px] text-[#5A6B60]">
                          {t('One Year — Management Trainee (Marketing)', 'ఒక సంవత్సరం — మేనేజ్‌మెంట్ ట్రైనీ (మార్కెటింగ్)')}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[#D89B18]" />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-[#17251E]">
                          {t('Mandal Agriculture Officer (MAO)', 'మండల వ్యవసాయ అధికారి (MAO)')}
                        </p>
                        <p className="text-[10px] text-[#5A6B60]">
                          {t('Department of Agriculture, Government of Telangana — Current Posting: Tiryani Mandal', 'వ్యవసాయ శాఖ, తెలంగాణ ప్రభుత్వం — ప్రస్తుత పోస్టింగ్: తిర్యాణి మండలం')}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Technical Skills */}
                <div className="rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-5">
                  <div className="flex items-center gap-2 mb-4">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-[#24A85C]">
                      <Zap className="h-4 w-4" />
                    </div>
                    <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#17251E]">
                      {t('Technical Expertise', 'సాంకేతిక నైపుణ్యం')}
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {[
                      { label: 'React.js / TypeScript', icon: '⚛️' },
                      { label: 'Supabase / PostgreSQL', icon: '🗄️' },
                      { label: 'Vite / PWA', icon: '📱' },
                      { label: 'Tailwind CSS', icon: '🎨' },
                      { label: 'Cloudflare / Vercel', icon: '☁️' },
                      { label: 'AI / LLM Integration', icon: '🤖' },
                    ].map((skill) => (
                      <div
                        key={skill.label}
                        className="flex items-center gap-2 rounded-lg border border-[#E2DAC4]/70 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#2A382F]"
                      >
                        <span>{skill.icon}</span>
                        <span>{skill.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Vision Statement */}
          <div className="relative mt-10 overflow-hidden rounded-2xl border border-[#E2DAC4] bg-emerald-50 p-8 shadow-sm sm:p-10">
            <div className="relative mx-auto max-w-3xl text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#D89B18]/40 bg-[#F3E7C8] text-[#D89B18]">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="font-[var(--font-stylish)] text-xl font-extrabold text-[#17251E] sm:text-2xl">
                {t('The Vision Behind AGRONIX', 'అగ్రోనిక్స్ వెనుక దృక్పథం')}
              </h3>
              <p className="mt-4 text-sm leading-relaxed text-justify font-serif text-[#3E4A42] sm:text-base">
                {t(
                  'To make agricultural administration smarter, more efficient, accessible, and technology-driven. Technology should not complicate agricultural work — it should simplify processes, reduce repetitive efforts, improve accessibility, and empower the people working at the grassroots level.',
                  'వ్యవసాయ పరిపాలనను మరింత సమర్థవంతంగా, సాంకేతిక ఆధారితంగా మరియు అందరికీ అందుబాటులో ఉండేలా తీర్చిదిద్దడం. సాంకేతికత వ్యవసాయ పనులను క్లిష్టతరం చేయకూడదు — ప్రక్రియలను సులభతరం చేయాలి, పునరావృత శ్రమను తగ్గించాలి, సేవలను చేరువ చేయాలి మరియు క్షేత్రస్థాయి సిబ్బంది, రైతులకు నిజమైన సాధికారతను అందించాలి.'
                )}
              </p>
              <p className="mt-4 text-xs font-semibold text-[#8F6113]">
                {t('— K. Vinay Reddy, M.Sc. (Ag.)', '— కె. వినయ్ రెడ్డి, M.Sc. (Ag.)')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── Call to Action Banner ──────────────── */}
      <section className="bg-transparent py-12 sm:py-14">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-700 bg-emerald-700 text-white shadow-md">
            <Tractor className="h-7 w-7" />
          </div>

          <h2 className={`font-[var(--font-stylish)] text-2xl font-extrabold text-[#17251E] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
            {t('Ready to Experience Modern Agricultural Management?', 'ఆధునిక వ్యవసాయ పరిపాలనా వేదికను ప్రారంభించడానికి సిద్ధమా?')}
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[#3E4A42]">
            {t(
              'Sign in with your officer credentials or dealer phone number to access all portal tools.',
              'అన్ని పోర్టల్ సాధనాలను ఉపయోగించుకోవడానికి మీ అధికారి వివరాలు లేదా డీలర్ మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి.'
            )}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg bg-emerald-700 px-7 py-3.5 text-sm font-bold text-white shadow-lg transition hover:bg-emerald-800 active:scale-[0.98]"
            >
              <LogIn className="h-4 w-4" />
              <span>{t('Direct to Login Page', 'నేరుగా లాగిన్ అవ్వండి')}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-emerald-700/30 bg-transparent px-7 py-3.5 text-sm font-bold text-[#15803D] transition hover:border-emerald-700 hover:bg-emerald-100"
            >
              <span>{t('Register as New Officer', 'కొత్త అధికారిగా నమోదు చేసుకోండి')}</span>
            </button>
          </div>
        </div>
      </section>
      </main>

      {/* ──────────────── Professional Footer ──────────────── */}
      <footer className="border-t border-[#E2DAC4] bg-emerald-50 px-4 pb-10 pt-10 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Brand column */}
            <div className="space-y-3 sm:col-span-2">
              <div className="flex items-center gap-2.5">
                <PortalLogo size="sm" />
                <div>
                  <span className="agronix-wordmark block text-base font-extrabold tracking-[0.04em]">
                    {language === 'te' ? (
                      <span className="agronix-letter text-[#14532D]" aria-hidden="true">{t('Agronix', 'అగ్రోనిక్స్')}</span>
                    ) : (
                      splitGraphemes(t('Agronix', 'Agronix')).map((ch, i) => (
                        <span key={i} className="agronix-letter text-[#14532D]" style={{ animationDelay: `${i * 35}ms` }} aria-hidden="true">{ch}</span>
                      ))
                    )}
                    <span className="sr-only">{t('Agronix', 'అగ్రోనిక్స్')}</span>
                  </span>
                  <p className="text-[10px] font-semibold text-[#5A6B60]">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </p>
                </div>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-justify text-[#3E4A42]">
                {t(
                  'An integrated governance and precision agriculture platform supporting Agriculture Officers, Input Retailers, and Farmers. Built with offline-first PWA architecture and enterprise security.',
                  'వ్యవసాయ అధికారులు, డీలర్లు మరియు రైతులకు సహాయపడే సమగ్ర పాలన మరియు శాస్త్రీయ వ్యవసాయ వేదిక. ఆఫ్‌లైన్-ఫస్ట్ PWA సాంకేతికతతో భద్రంగా రూపొందించబడింది.'
                )}
              </p>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#166534]">
                <MapPin className="h-3.5 w-3.5" />
                {t('Kumurambheem Asifabad District', 'కొమరం భీమ్ ఆసిఫాబాద్ జిల్లా')}
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <p className="text-xs font-extrabold text-black">
                {t('Quick Tools', 'త్వరిత సాధనాలు')}
              </p>
              <ul className="mt-3 space-y-2 text-xs font-medium text-[#3E4A42]">
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/fertilizer-calculator' : '/login')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('Fertilizer Calculator', 'ఎరువుల కాలిక్యులేటర్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/crop-doctor' : '/login')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('Crop Doctor Diagnostics', 'క్రాప్ డాక్టర్ వ్యాధి నిర్ధారణ')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/agrochemicals' : '/login')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('CIBRC Database', 'CIBRC డేటాబేస్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/acts-and-orders' : '/login')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('Acts & Ready Reckoners', 'చట్టాలు & రెడీ రెకనర్')}
                  </button>
                </li>
              </ul>
            </div>

            {/* Portal Access */}
            <div>
              <p className="text-xs font-extrabold text-black">
                {t('Portal Sign In', 'పోర్టల్ ప్రవేశం')}
              </p>
              <ul className="mt-3 space-y-2 text-xs font-medium text-[#3E4A42]">
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="cursor-pointer font-bold text-[#166534] hover:underline">
                    {t('Officer Sign In →', 'అధికారుల లాగిన్ →')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('Dealer Portal Sign In', 'డీలర్ పోర్టల్ లాగిన్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/register')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('New Officer Sign Up', 'కొత్త అధికారి నమోదు')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/forgot-password')} className="cursor-pointer font-semibold text-[#166534] hover:underline">
                    {t('Reset Password', 'పాస్‌వర్డ్ రీసెట్')}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-[#E2DAC4] pt-6 text-center text-xs text-[#3E4A42]">
            <OfficialChannelsSidebar inline />
            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold">
              <button type="button" onClick={() => navigate('/disclaimer')} className="cursor-pointer text-[#166534] hover:underline">
                {t('Disclaimer', 'నిరాకరణ')}
              </button>
              <span className="text-[#C9BFA3]">&bull;</span>
              <button type="button" onClick={() => navigate('/privacy-policy')} className="cursor-pointer text-[#166534] hover:underline">
                {t('Privacy Policy', 'గోప్యతా విధానం')}
              </button>
              <span className="text-[#C9BFA3]">&bull;</span>
              <button type="button" onClick={() => navigate('/terms-conditions')} className="cursor-pointer text-[#166534] hover:underline">
                {t('Terms & Conditions', 'నిబంధనలు & షరతులు')}
              </button>
              <span className="text-[#C9BFA3]">&bull;</span>
              <button type="button" onClick={() => navigate('/security-trust')} className="cursor-pointer text-[#166534] hover:underline">
                {t('Security & Trust', 'భద్రత & నమ్మకం')}
              </button>
            </div>
            <p className="mt-3">
              &copy; 2026 {t('Agronix', 'అగ్రోనిక్స్')}, {t('All Rights Reserved.', 'సర్వ హక్కులు ప్రత్యేకించబడ్డాయి.')}
            </p>
            <p className="mt-1 text-[11px] text-[#5A6B60]">
              {t(
                'Developed & maintained by K. Vinay Reddy, MAO, Tiryani · Kumurambheem Asifabad District',
                'రూపకల్పన & నిర్వహణ: కె. వినయ్ రెడ్డి, MAO, తిర్యాణి · కొమరం భీమ్ ఆసిఫాబాద్ జిల్లా'
              )}
            </p>
          </div>
        </div>
      </footer>

      {/* WhatsApp floating button — stacked above Grievances */}
      <a
        href="https://wa.me/918308487046"
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('WhatsApp: 83084 87046', 'వాట్సాప్: 83084 87046')}
        title={t('Contact via WhatsApp: 83084 87046', 'వాట్సాప్ ద్వారా సంప్రదించండి: 83084 87046')}
        className="fixed bottom-20 right-4 z-50 flex h-12 w-12 animate-slide-up items-center justify-center rounded-full bg-gradient-to-r from-[#25D366] to-[#1eb856] text-white shadow-xl shadow-emerald-600/40 ring-1 ring-white/20 backdrop-blur transition hover:-translate-y-0.5 hover:shadow-2xl"
      >
        <span className="relative flex h-12 w-12 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-[#25D366]/50" />
          <svg viewBox="0 0 24 24" fill="currentColor" className="relative h-5 w-5" aria-hidden="true">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
        </span>
      </a>
      <FloatingActions />
      <ScrollToTopButton />
    </div>
  );
}

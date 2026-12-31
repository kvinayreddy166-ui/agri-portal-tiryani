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
  Code2,
  Database,
  FileCheck,
  FileText,
  FlaskConical,
  Globe,
  HelpCircle,
  Leaf,
  LogIn,
  MapPin,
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
    <div className="min-h-screen bg-[#f5f7f4] text-[#112119]">
      {/* ──────────────────────── Top Bar & Navbar ──────────────────────── */}
      <header className="fixed inset-x-0 top-0 z-50 border-b border-emerald-950/15 bg-white shadow-[0_4px_20px_-8px_rgba(5,46,22,0.22)] transform-gpu">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          {/* Brand */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="group flex min-w-0 items-center gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 rounded-lg"
          >
            <div className="shrink-0 transition-transform duration-300 group-hover:scale-105">
              <PortalLogo size="md" />
            </div>
            <div className="min-w-0 border-l border-emerald-950/15 pl-3">
              <div className="agronix-wordmark flex items-baseline truncate text-[19px] font-black uppercase tracking-[0.11em] leading-none drop-shadow-[0_1px_0_rgba(255,255,255,0.7)] sm:text-[22px] sm:tracking-[0.13em]">
                {'AGRO'.split('').map((ch, i) => (
                  <span
                    key={`a-${i}`}
                    className="agronix-letter bg-gradient-to-b from-[#042411] via-[#0b4626] to-[#166534] bg-clip-text text-transparent"
                    style={{ animationDelay: `${i * 35}ms` }}
                    aria-hidden="true"
                  >
                    {ch}
                  </span>
                ))}
                {'NIX'.split('').map((ch, i) => (
                  <span
                    key={`n-${i}`}
                    className="agronix-letter bg-gradient-to-b from-[#8A5A08] via-[#C99422] to-[#9A6A14] bg-clip-text text-transparent"
                    style={{ animationDelay: `${(i + 4) * 35}ms` }}
                    aria-hidden="true"
                  >
                    {ch}
                  </span>
                ))}
                <span className="sr-only">Agronix</span>
              </div>
              <div
                aria-hidden="true"
                className="my-0.5 h-[1.5px] w-full max-w-[155px] bg-gradient-to-r from-[#0f4c29]/45 via-[#C99422]/80 to-transparent"
              />
              <p className="truncate text-[8px] font-bold uppercase tracking-[0.12em] text-[#7A5614] sm:text-[9px] sm:tracking-[0.14em]">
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
              className="relative flex h-7 items-center rounded-full border border-emerald-700/30 bg-emerald-50/90 p-0.5 shadow-sm"
            >
              <span
                aria-hidden="true"
                className={`absolute left-0.5 top-0.5 h-6 w-[calc(50%-2px)] rounded-full bg-gradient-to-r from-[#15803D] to-[#0f4c29] shadow-md ring-1 ring-[#D89B18]/60 transition-transform duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] ${language === 'te' ? 'translate-x-[calc(100%+0px)]' : 'translate-x-0'}`}
              />
              <button
                type="button"
                onClick={() => language !== 'en' && toggleLanguage()}
                aria-pressed={language === 'en'}
                className={`relative z-10 flex h-6 w-7 items-center justify-center rounded-full text-[10px] font-black transition-colors duration-200 ${language === 'en' ? 'text-white' : 'text-[#4B5D52] hover:text-[#112119]'}`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => language !== 'te' && toggleLanguage()}
                aria-pressed={language === 'te'}
                className={`relative z-10 flex h-6 w-7 items-center justify-center rounded-full text-[10px] font-black transition-colors duration-200 ${language === 'te' ? 'text-white' : 'text-[#4B5D52] hover:text-[#112119]'}`}
              >
                తె
              </button>
            </div>

            {/* Premium animated menu button */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                aria-label={menuOpen ? t('Close menu', 'మెనూ మూసివేయండి') : t('Open menu', 'మెనూ తెరవండి')}
                className="group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-transparent transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D89B18] focus-visible:ring-offset-2 active:scale-90"
              >
                <span className="relative flex h-[13px] w-[18px] flex-col items-end justify-between" aria-hidden="true">
                  <span
                    className={`h-[2.5px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] origin-center ${
                      menuOpen ? 'w-[18px] translate-y-[5.25px] rotate-45 bg-[#0f4c29]' : 'w-[18px] bg-[#0f4c29]'
                    }`}
                  />
                  <span
                    className={`h-[2.5px] rounded-full transition-all duration-200 ease-out ${
                      menuOpen ? 'w-0 opacity-0 bg-[#D89B18]' : 'w-3 bg-[#D89B18] group-hover:w-[18px]'
                    }`}
                  />
                  <span
                    className={`h-[2.5px] rounded-full transition-all duration-300 ease-[cubic-bezier(0.34,1.4,0.64,1)] origin-center ${
                      menuOpen ? 'w-[18px] -translate-y-[5.25px] -rotate-45 bg-[#0f4c29]' : 'w-[14px] bg-[#0f4c29] group-hover:w-[18px]'
                    }`}
                  />
                </span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-orientation="vertical"
                  className="absolute right-0 top-full z-50 mt-3 w-[21rem] overflow-hidden rounded-2xl border border-emerald-950/15 bg-white shadow-[0_28px_64px_-16px_rgba(4,33,18,0.38)] transition-all duration-200"
                >
                  {/* Signature emerald-gold accent bar */}
                  <div aria-hidden="true" className="h-1 bg-gradient-to-r from-[#0f4c29] via-[#D89B18] to-[#0f4c29]" />

                  <div className="p-2.5">
                    {/* Account / Access Section */}
                    <div className="space-y-1">
                      {user ? (
                        <div className="mb-2.5 rounded-xl bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] p-3 text-white shadow-md">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E6AA24] to-[#B77F14] text-xs font-extrabold text-[#042112] shadow-sm ring-2 ring-[#F5D27A]/40">
                              {user.email?.charAt(0).toUpperCase() || 'O'}
                            </div>
                            <div className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-bold text-white">
                                {user.email}
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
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
                        className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent p-2.5 text-left transition-all duration-150 hover:border-emerald-700/15 hover:bg-emerald-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f4c29] to-[#15803D] text-white shadow-sm ring-1 ring-[#D89B18]/30 transition-transform duration-150 group-hover:scale-105">
                            <LogIn className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-extrabold text-[#112119] transition-colors group-hover:text-[#0f4c29]">
                              {user ? t('Go to Dashboard', 'డ్యాష్‌బోర్డ్‌కి వెళ్లండి') : t('Sign In', 'లాగిన్')}
                            </span>
                            <span className="block text-[11px] font-medium text-[#4B5D52]">
                              {user ? t('Open officer workspace', 'అధికారి వర్క్‌స్పేస్') : t('Officer or Dealer login', 'అధికారి లేదా డీలర్ లాగిన్')}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#0f4c29]" />
                      </button>

                      {/* Register as Officer (when not logged in) */}
                      {!user && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setMenuOpen(false); navigate('/register'); }}
                          className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent p-2.5 text-left transition-all duration-150 hover:border-[#D89B18]/30 hover:bg-[#FDF8EC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E6AA24] to-[#B77F14] text-white shadow-sm transition-transform duration-150 group-hover:scale-105">
                              <UserPlus className="h-4 w-4" />
                            </span>
                            <div className="min-w-0">
                              <span className="block text-sm font-extrabold text-[#112119] transition-colors group-hover:text-[#734C08]">
                                {t('Register as Officer', 'అధికారి నమోదు')}
                              </span>
                              <span className="block text-[11px] font-medium text-[#4B5D52]">
                                {t('New officer registration', 'కొత్త అధికారి ఖాతా నమోదు')}
                              </span>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#9A6A14]" />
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
                        className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent p-2.5 text-left transition-all duration-150 hover:border-emerald-700/15 hover:bg-[#f4f7f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#0f4c29] ring-1 ring-emerald-700/15 transition-all duration-150 group-hover:bg-[#0f4c29] group-hover:text-[#F5D27A]">
                            <Sparkles className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-extrabold text-[#112119] transition-colors group-hover:text-[#0f4c29]">
                              {t('Features & Tools', 'ఫీచర్లు & సాధనాలు')}
                            </span>
                            <span className="block text-[11px] font-medium text-[#4B5D52]">
                              {t('All modules & inspection hub', 'అన్ని మాడ్యూల్‌లు & సాధనాలు')}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#0f4c29]" />
                      </button>

                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setMenuOpen(false); document.getElementById('help')?.scrollIntoView({ behavior: 'smooth' }); }}
                        className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent p-2.5 text-left transition-all duration-150 hover:border-[#D89B18]/25 hover:bg-[#FDF8EC]/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF6E3] text-[#9A6A14] ring-1 ring-[#D89B18]/25 transition-all duration-150 group-hover:bg-[#D89B18] group-hover:text-white">
                            <HelpCircle className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-extrabold text-[#112119] transition-colors group-hover:text-[#734C08]">
                              {t('Help & FAQs', 'సహాయం & గైడ్‌లు')}
                            </span>
                            <span className="block text-[11px] font-medium text-[#4B5D52]">
                              {t('Step-by-step guides & answers', 'గైడ్‌లు & ప్రశ్నలు')}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#9A6A14]" />
                      </button>

                      <a
                        href="https://wa.me/918308487046"
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        onClick={() => setMenuOpen(false)}
                        className="group flex w-full cursor-pointer items-center justify-between rounded-xl border border-transparent p-2.5 text-left transition-all duration-150 hover:border-emerald-600/20 hover:bg-emerald-50/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F8EE] text-[#15803D] ring-1 ring-[#25D366]/30 transition-all duration-150 group-hover:bg-[#25D366] group-hover:text-white">
                            <Smartphone className="h-4 w-4" />
                          </span>
                          <div className="min-w-0">
                            <span className="block text-sm font-extrabold text-[#112119] transition-colors group-hover:text-[#0f4c29]">
                              {t('WhatsApp Helpdesk', 'వాట్సాప్ హెల్ప్‌డెస్క్')}
                            </span>
                            <span className="block text-[11px] font-medium text-[#4B5D52]">
                              {t('Direct officer assistance', 'అధికారుల ప్రత్యక్ష సహాయం')}
                            </span>
                          </div>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#15803D]" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="pt-16">
      {/* ──────────────────────── Hero Section ──────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] text-white">
        {/* Lush paddy crop field photography blended beneath emerald scrim */}
        <img
          src="/images/paddy.webp"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          decoding="async"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#042112]/90 via-[#063b22]/70 to-[#042112]/55"
        />
        {/* Ambient harvest light (radial-gradient avoids expensive GPU blur compositing) */}
        <div
          aria-hidden="true"
          className="landing-float-slow pointer-events-none absolute -right-24 -top-16 h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,rgba(216,155,24,0.28)_0%,rgba(216,155,24,0.08)_45%,transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="landing-float-slow pointer-events-none absolute -bottom-32 -left-24 h-[28rem] w-[28rem] rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.22)_0%,rgba(52,211,153,0.06)_45%,transparent_70%)]"
          style={{ animationDelay: '2.5s' }}
        />

        <div className="relative mx-auto max-w-7xl px-4 pb-20 pt-12 sm:px-6 sm:pb-24 sm:pt-16 lg:px-8 lg:pb-28 lg:pt-20">
          <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Headlines & CTA */}
            <div className="space-y-6 lg:col-span-7">
              <h1 className={`landing-fade-up font-[var(--font-stylish)] text-3xl font-extrabold text-white sm:text-4xl md:text-5xl lg:text-[3.4rem] ${language === 'te' ? 'leading-[1.45] tracking-normal' : 'leading-[1.08] tracking-tight'}`}>
                {t('Empowering Agriculture Through', 'వ్యవసాయానికి ఆధునిక సాంకేతికత')}
                <br />
                <ShinyText
                  text={t('Digital Intelligence & Enforcement', 'డిజిటల్ సాధనాలు & చట్టబద్ధ పర్యవేక్షణ')}
                  color="#F5D27A"
                  shineColor="#FFF8E1"
                  speed={4.5}
                  shineWidth={55}
                  trigger="view"
                />
              </h1>

              <p className="landing-fade-up max-w-2xl text-sm leading-relaxed text-emerald-50/90 sm:text-base" style={{ animationDelay: '90ms' }}>
                {t(
                  'A high-performance platform uniting Agriculture Officers, authorized Input Dealers, and Farmers. From statutory inspections (Seeds, Fertilizers, Insecticides) to precision farm calculators and AI diagnostic advisory — built to work 100% offline in the field.',
                  'వ్యవసాయ అధికారులు, అధీకృత డీలర్లు మరియు రైతులకు అనుసంధాన వేదిక. చట్టబద్ధ తనిఖీలు (విత్తనాలు, ఎరువులు, పురుగుమందులు), శాస్త్రీయ కాలిక్యులేటర్లు మరియు AI పంట సలహాలతో — క్షేత్రస్థాయిలో 100% ఆఫ్‌లైన్‌లో పనిచేసేలా రూపొందించబడింది.'
                )}
              </p>

              {/* Action Buttons */}
              <div className="landing-fade-up flex flex-wrap items-center gap-3.5 pt-2" style={{ animationDelay: '180ms' }}>
                <button
                  type="button"
                  onClick={() => navigate(user ? '/dashboard' : '/login')}
                  className="group inline-flex cursor-pointer items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#E6AA24] to-[#C8880E] px-6 py-3.5 text-sm font-extrabold text-[#042112] shadow-[0_14px_30px_-10px_rgba(216,155,24,0.65)] transition hover:from-[#F2B935] hover:to-[#D89B18] active:scale-[0.98]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{user ? t('Go to Dashboard', 'డ్యాష్‌బోర్డ్‌కి వెళ్లండి') : t('Officer & Dealer Login', 'అధికారి & డీలర్ లాగిన్')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate(user ? '/officer-toolkit/farm-calculators' : '/login')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:border-[#F5D27A]/60 hover:bg-white/20 active:scale-[0.98]"
                >
                  <Calculator className="h-4 w-4 text-[#F5D27A]" />
                  <span>{t('Try Free Calculators', 'ఉచిత కాలిక్యులేటర్లు')}</span>
                </button>
              </div>

              {/* Badges / Trust points */}
              <div className="landing-fade-up flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-4 text-xs font-semibold text-emerald-100/90" style={{ animationDelay: '260ms' }}>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span>{t('FCO 1985, Seeds Act 1966, Insecticide Act 1968 Ready', 'FCO 1985, విత్తనాల చట్టం 1966, పురుగుమందుల చట్టం 1968 నిబంధనలు')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span>{t('Zero-Loss Offline Sync', 'పూర్తి ఆఫ్‌లైన్ వర్కింగ్ & ఆటో సింక్')}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
                  <span>{t('English & Telugu Support', 'తెలుగు & ఇంగ్లీష్ ద్విభాషా సదుపాయం')}</span>
                </div>
              </div>
            </div>

            {/* Right Column: Officer Registration + Specimen notice */}
            <div className="space-y-5 lg:col-span-5">
              <div className="landing-fade-up rounded-2xl border border-white/15 bg-white/[0.08] p-5 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.5)] backdrop-blur-md transition-all duration-300 hover:border-[#F5D27A]/40 hover:bg-white/[0.11]" style={{ animationDelay: '140ms' }}>
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#E6AA24] to-[#C8880E] text-[#042112] shadow-md">
                    <UserCheck className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-extrabold text-white">{t('Officer Registration', 'అధికారి నమోదు')}</h2>
                    <p className="truncate text-[11px] font-semibold text-emerald-100/80">
                      {t('DAO · ADA · MAO · AEO — verified email access', 'DAO · ADA · MAO · AEO — ధ్రువీకరించిన ఇమెయిల్')}
                    </p>
                  </div>
                </div>

                <p className="mt-4 text-xs leading-relaxed text-emerald-50/85 sm:text-sm">
                  {t(
                    'Register as an Agriculture Officer for statutory inspection tools, forms, notices, dealer stock reconciliation, and offline field sync.',
                    'చట్టబద్ధ తనిఖీ సాధనాలు, ఫారాలు, నోటీసులు, డీలర్ స్టాక్ సమన్వయం మరియు ఆఫ్‌లైన్ ఫీల్డ్ సింక్ సేవల కోసం వ్యవసాయ అధికారిగా నమోదు చేసుకోండి.'
                  )}
                </p>

                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="group mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#F5D27A]/40 bg-emerald-600 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-500 active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>{t('Register as Agriculture Officer', 'వ్యవసాయ అధికారిగా నమోదు చేసుకోండి')}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                </button>
              </div>

              {/* Specimen statutory notice — authentic ivory paper artifact */}
              <div className="landing-notice-in relative -rotate-1 rounded-xl border border-[#E6D9B8] bg-[#FFFDF7] p-5 text-[#17251E] shadow-[0_26px_55px_-20px_rgba(0,0,0,0.65)] transition-all duration-300 hover:rotate-0 hover:-translate-y-1 hover:shadow-[0_30px_60px_-18px_rgba(0,0,0,0.72)]">
                <div className="flex items-start justify-between gap-3 border-b border-[#E8DFC8] pb-3">
                  <div>
                    <p className="font-[var(--font-stylish)] text-sm font-extrabold tracking-wide text-[#0f4c29]">
                      {t('STOP SALE NOTICE', 'స్టాప్ సేల్ నోటీసు')}
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-[#5A6B60]">
                      {t('Under Fertilizer (Control) Order, 1985', 'ఎరువుల (నియంత్రణ) ఉత్తర్వు, 1985 ప్రకారం')}
                    </p>
                  </div>
                  <span className="rounded border border-[#B3261E]/50 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-black tracking-wider text-[#B3261E]">
                    {t('SPECIMEN', 'నమూనా')}
                  </span>
                </div>

                <dl className="mt-3 space-y-1.5 text-xs leading-snug">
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

                <div className="mt-4 border-t border-dashed border-[#D6C7A3] pt-3">
                  <p className="text-[11px] font-semibold text-[#5A6B60]">
                    {t('Issued by: Mandal Agriculture Officer, Tiryani Mandal', 'జారీ అధికారి: మండల వ్యవసాయ అధికారి, తిర్యాణి మండలం')}
                  </p>
                  <div className="mt-4 flex items-end justify-between">
                    <p className="font-[var(--font-stylish)] text-[11px] font-bold italic text-[#9A6A14]">{t('Agronix', 'అగ్రోనిక్స్')}</p>
                    <div className="border-t border-[#17251E]/40 px-6 pt-1 text-center text-[11px] font-bold text-[#5A6B60]">
                      {t('Signature of Issuing Officer', 'జారీ చేసే అధికారి సంతకం')}
                    </div>
                  </div>
                </div>
              </div>
              <p className="px-1 text-[11px] leading-relaxed text-emerald-100/80">
                {t(
                  'Every notice Agronix generates arrives pre-filled — dealer licence, batch and Act section — ready to print or share.',
                  'AGRONIX రూపొందించే ప్రతి నోటీసు ముందుగా పూరించబడి ఉంటుంది — డీలర్ లైసెన్స్, బ్యాచ్ మరియు చట్ట సెక్షన్ — ముద్రించడానికి లేదా పంచుకోవడానికి సిద్ధం.'
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── Stats Band — elevated floating cards ──────────────── */}
      <section className="relative z-10 -mt-10 pb-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {STATS.map((s, idx) => {
              const isGold = idx % 2 === 1;
              return (
                <div
                  key={s.label}
                  className="landing-reveal group rounded-2xl border border-slate-200/80 bg-white px-5 py-6 text-center shadow-[0_18px_40px_-20px_rgba(5,46,22,0.22)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_24px_48px_-18px_rgba(5,46,22,0.3)]"
                  style={{ transitionDelay: `${idx * 65}ms` }}
                >
                  <div
                    className={`mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-md ${
                      isGold
                        ? 'bg-gradient-to-br from-[#E6AA24] to-[#B77F14]'
                        : 'bg-gradient-to-br from-[#166534] to-[#0a4f2d]'
                    }`}
                  >
                    <s.icon className="h-5 w-5" />
                  </div>
                  <dd className="font-[var(--font-stylish)] text-3xl font-extrabold tracking-tight text-[#0f4c29] tabular-nums sm:text-4xl">
                    <ShinyText
                      text={s.value}
                      color={isGold ? '#B77F14' : '#0f4c29'}
                      shineColor={isGold ? '#F5D27A' : '#16A34A'}
                      speed={3.2}
                      shineWidth={60}
                      trigger="view"
                    />
                  </dd>
                  <dt className="mt-1.5 text-xs font-extrabold text-[#112119]">
                    {language === 'te' ? s.labelTe : s.label}
                  </dt>
                  <dd className={`mt-0.5 text-[11px] font-semibold text-[#64746B] ${language === 'te' ? 'leading-normal' : ''}`}>
                    {language === 'te' ? s.subTe : s.sub}
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </section>

      {/* ──────────────── Ecosystem Tabs ──────────────── */}
      {/* ──────────────── Who Is Agronix For (Interactive 3-Pillar Ecosystem) ──────────────── */}
      <section className="border-b border-slate-200/80 bg-[#f5f7f4] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-50 px-3.5 py-1 text-xs font-extrabold text-[#0f4c29] shadow-sm">
              <Users className="h-3.5 w-3.5" />
              {t('Stakeholder Ecosystem', 'భాగస్వామ్య వ్యవస్థ')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#112119] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('One Platform Built for Three Core Communities', 'ఒకే పోర్టల్ — ముగ్గురు కీలక భాగస్వాములకు')}
            </h2>
            <p className="mt-2 text-sm text-[#4B5D52]">
              {t('Seamlessly bridging agricultural administration, input retail, and field-level farming.', 'వ్యవసాయ పాలన, డీలర్ నెట్‌వర్క్ మరియు రైతు సేవల అనుసంధానం.')}
            </p>
          </div>

          {/* Tab selector */}
          <div className="mt-9 flex justify-center">
            <div className="inline-flex max-w-full overflow-x-auto rounded-full border border-slate-200/90 bg-white p-1.5 shadow-sm">
              {ECOSYSTEM_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as 'officers' | 'dealers' | 'farmers')}
                    aria-pressed={isActive}
                    className={`flex shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full px-5 py-2.5 text-xs font-bold transition-all sm:text-sm ${
                      isActive
                        ? 'bg-gradient-to-r from-[#0f4c29] to-[#15803D] text-white shadow-md ring-1 ring-[#D89B18]/40'
                        : 'text-[#4B5D52] hover:bg-emerald-50 hover:text-[#0f4c29]'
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
          <div key={activeTab} className="landing-tab-enter mt-8 overflow-hidden rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_20px_50px_-24px_rgba(5,46,22,0.18)] sm:p-10">
            <div className="grid items-center gap-8 md:grid-cols-12">
              <div className="space-y-4 md:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#D89B18]/35 bg-[#FDF6E3] px-3.5 py-1 text-xs font-extrabold text-[#8A5A0A]">
                  <currentTab.icon className="h-4 w-4 text-[#B77F14]" />
                  <span>{language === 'te' ? currentTab.labelTe : currentTab.label}</span>
                </div>
                <h3 className={`font-[var(--font-stylish)] text-xl font-extrabold text-[#0f4c29] sm:text-2xl ${language === 'te' ? 'leading-[1.45] tracking-normal' : 'tracking-tight'}`}>
                  {language === 'te' ? currentTab.headlineTe : currentTab.headline}
                </h3>
                <p className="text-sm leading-relaxed text-[#3E4E45]">
                  {language === 'te' ? currentTab.descriptionTe : currentTab.description}
                </p>

                <ul className="space-y-2.5 border-t border-slate-100 pt-4">
                  {(language === 'te' ? currentTab.featuresTe : currentTab.features).map((feat, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-xs font-semibold text-[#1E3328] sm:text-sm">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* High-contrast Deep Emerald live desk preview with tab-specific imagery */}
              <div className="flex justify-center md:col-span-5">
                <div className="relative w-full max-w-sm overflow-hidden rounded-2xl border border-emerald-800/40 bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] p-6 text-white shadow-[0_24px_48px_-18px_rgba(4,33,18,0.45)]">
                  <img
                    src={
                      activeTab === 'officers'
                        ? '/images/ecosystem-officers.webp'
                        : activeTab === 'dealers'
                        ? '/images/ecosystem-dealers.webp'
                        : '/images/ecosystem-farmers.webp'
                    }
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-45"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#042112]/80 via-[#042112]/70 to-[#042112]/90"
                  />
                  <div className="relative">
                  <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/15 pb-3">
                    <span className="truncate text-xs font-extrabold tracking-wide text-[#F5D27A]">
                      {activeTab === 'officers'
                        ? t('MAO / ADA Desk', 'MAO / ADA డెస్క్')
                        : activeTab === 'dealers'
                        ? t('Stock & Allocation', 'స్టాక్ & కేటాయింపులు')
                        : t('Farmer Advisory', 'రైతు సలహా కేంద్రం')}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-200">
                      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-[#4ADE80]" />
                      {t('Live', 'లైవ్')}
                    </span>
                  </div>
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.08] p-3 backdrop-blur-sm">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/30">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {activeTab === 'officers'
                            ? t('Form VIII (Sampling Notice)', 'ఫారం VIII (శాంప్లింగ్ నోటీసు)')
                            : activeTab === 'dealers'
                            ? t('Dealer Quota Receipt #2026', 'డీలర్ కోటా రసీదు #2026')
                            : t('Crop Diagnostic: Cotton BG-II', 'పంట నిర్ధారణ: పత్తి BG-II')}
                        </p>
                        <p className="truncate text-[11px] font-medium text-[#F5D27A]/90">{t('Kumurambheem Asifabad', 'కొమరం భీమ్ ఆసిఫాబాద్')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.08] p-3 backdrop-blur-sm">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D89B18]/25 text-[#F5D27A] ring-1 ring-[#F5D27A]/30">
                        <Calculator className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {activeTab === 'officers'
                            ? t('Stop Sale Order Generator', 'స్టాప్ సేల్ ఆర్డర్ జెనరేటర్')
                            : activeTab === 'dealers'
                            ? t('Fertilizer POS Reconciliation', 'ఎరువుల POS రికార్డుల సరిపోలిక')
                            : t('Optimal N-P-K & Micronutrient Dosing', 'ఖచ్చితమైన N-P-K & పోషకాల మోతాదు')}
                        </p>
                        <p className="truncate text-[11px] font-medium text-[#F5D27A]/90">{t('Verified Fertilizer Spec', 'ధ్రువీకృత ఎరువుల ప్రమాణాలు')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-white/[0.08] p-3 backdrop-blur-sm">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/30">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">
                          {activeTab === 'officers'
                            ? t('Enforcement Tracker & Case Log', 'ఎన్‌ఫోర్స్‌మెంట్ ట్రాకర్ & కేసుల రికార్డు')
                            : activeTab === 'dealers'
                            ? t('License Renewal Status: Active', 'లైసెన్స్ రెన్యువల్ స్థితి: యాక్టివ్')
                            : t('Official Officer Directory Support', 'అధికారుల సంప్రదింపుల మద్దతు')}
                        </p>
                        <p className="truncate text-[11px] font-medium text-[#F5D27A]/90">{t('Statutory Standard', 'చట్టబద్ధ నిబంధనల ప్రమాణం')}</p>
                      </div>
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
      <section id="features" className="scroll-mt-20 bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D89B18]/45 bg-[#FDF6E3] px-3.5 py-1 text-xs font-extrabold text-[#8A5A0A] shadow-sm">
              <Sparkles className="h-3.5 w-3.5 text-[#B77F14]" />
              {t('Full System Capabilities', 'సమగ్ర మాడ్యూల్స్')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#112119] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('A Modern Toolkit Built Around Field Reality', 'క్షేత్రస్థాయి అవసరాలకు తగిన సాధనాలు')}
            </h2>
            <p className="mt-2 text-sm text-[#4B5D52]">
              {t('Engineered without bloated fluff — every module directly serves statutory compliance or agricultural productivity.', 'ఎటువంటి అనవసరపు హంగులు లేకుండా, వాస్తవ అవసరాల కోసమే రూపొందించబడింది.')}
            </p>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {MODULE_HIGHLIGHTS.map((mod, idx) => {
              const isGold = mod.badgeColor === 'gold';
              return (
                <div
                  key={mod.title}
                  className={`landing-reveal group relative flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200/85 bg-white p-5 shadow-[0_8px_24px_-16px_rgba(5,46,22,0.16)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_22px_40px_-18px_rgba(5,46,22,0.22)] ${
                    isGold ? 'hover:border-[#D89B18]/60' : 'hover:border-emerald-600/50'
                  }`}
                  style={{ transitionDelay: `${(idx % 4) * 65}ms` }}
                >
                  <div
                    aria-hidden="true"
                    className={`absolute inset-x-0 top-0 h-1 transition-opacity duration-300 ${
                      isGold
                        ? 'bg-gradient-to-r from-[#E6AA24] to-[#B77F14]'
                        : 'bg-gradient-to-r from-[#0f4c29] to-[#16A34A]'
                    }`}
                  />
                  <div className="flex items-start justify-between gap-3 pt-1">
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-md transition-transform duration-300 group-hover:scale-105 ${
                        isGold
                          ? 'bg-gradient-to-br from-[#E6AA24] to-[#B77F14]'
                          : 'bg-gradient-to-br from-[#166534] to-[#0a4f2d]'
                      }`}
                    >
                      <mod.icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                        isGold
                          ? 'border-[#D89B18]/45 bg-[#FDF6E3] text-[#8A5A0A]'
                          : 'border-emerald-700/20 bg-emerald-50 text-[#0f4c29]'
                      }`}
                    >
                      {language === 'te' && mod.badgeTe ? mod.badgeTe : mod.badge}
                    </span>
                  </div>

                  <h3 className={`mt-4 font-[var(--font-stylish)] text-base font-extrabold leading-snug text-[#112119] ${language === 'te' ? 'leading-[1.55] tracking-normal' : ''}`}>
                    {language === 'te' ? mod.titleTe : mod.title}
                  </h3>
                  <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-[#4B5D52]">
                    {language === 'te' ? mod.descTe : mod.desc}
                  </p>

                  <div className="mt-auto pt-4">
                    <div className="border-t border-slate-100 pt-3.5">
                    <button
                      type="button"
                      onClick={() => navigate(user ? mod.route : '/login')}
                      className={`flex w-full cursor-pointer items-center justify-between text-xs font-extrabold transition ${
                        isGold
                          ? 'text-[#9A6A14] hover:text-[#734C08]'
                          : 'text-[#0f4c29] hover:text-emerald-700'
                      }`}
                    >
                      <span>{t('Open Module', 'మాడ్యూల్ తెరవండి')}</span>
                      <ChevronRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-1" />
                    </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ──────────────── Direct Grievance & Public Helpdesk ──────────────── */}
      <section id="help" className="scroll-mt-20 bg-white py-10 sm:py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0d5431] p-8 text-white shadow-[0_28px_60px_-24px_rgba(4,33,18,0.55)] sm:p-12">
            <img
              src="/images/fertilizer-banner.webp"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-50"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#042112]/90 via-[#063b22]/70 to-[#042112]/45"
            />
            <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-16 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(216,155,24,0.28)_0%,rgba(216,155,24,0.08)_45%,transparent_70%)]" />
            <div aria-hidden="true" className="pointer-events-none absolute -bottom-20 -left-12 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(52,211,153,0.22)_0%,rgba(52,211,153,0.06)_45%,transparent_70%)]" />
            <div className="relative grid items-center gap-8 md:grid-cols-12">
              <div className="space-y-3 md:col-span-8">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D27A]/40 bg-[#D89B18]/20 px-3.5 py-1 text-xs font-extrabold text-[#F5D27A]">
                  <HelpCircle className="h-3.5 w-3.5" />
                  <span>{t('Farmer Grievance & Assistance', 'రైతు సమస్యల పరిష్కారం & సహాయం')}</span>
                </div>
                <h3 className={`font-[var(--font-stylish)] text-2xl font-extrabold text-white sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
                  {t('Facing Fertilizer Shortages or Seed Quality Issues?', 'ఎరువుల కొరత లేదా నాణ్యత సమస్యలు ఎదుర్కొంటున్నారా?')}
                </h3>
                <p className="max-w-2xl text-xs leading-relaxed text-emerald-50/90 sm:text-sm">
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
                  className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E6AA24] to-[#C8880E] px-6 py-3.5 text-xs font-extrabold text-[#042112] shadow-[0_14px_28px_-10px_rgba(216,155,24,0.6)] transition hover:from-[#F2B935] hover:to-[#D89B18] active:scale-[0.98] sm:text-sm"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{t('View Agriculture Officers Directory', 'వ్యవసాయ అధికారుల డైరెక్టరీ')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── About the Developer ──────────────── */}
      <section className="border-t border-slate-200/80 bg-[#f5f7f4] py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700/20 bg-emerald-50 px-3.5 py-1 text-xs font-extrabold text-[#0f4c29] shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              {t('The Visionary', 'ఆవిష్కర్త')}
            </span>
            <h2 className={`mt-3 font-[var(--font-stylish)] text-2xl font-extrabold text-[#112119] sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
              {t('About the Developer', 'డెవలపర్ గురించి')}
            </h2>
            <p className="mt-2 text-sm text-[#4B5D52]">
              {t('Bridging agricultural science with modern digital innovation', 'వ్యవసాయ శాస్త్రం & ఆధునిక డిజిటల్ నవీకరణకు అనుసంధానం')}
            </p>
          </div>

          <div className="mt-12 grid gap-8 lg:grid-cols-12 lg:items-stretch">
            {/* Left Column: Profile Overview */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              {/* Profile Card */}
              <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-[0_18px_40px_-22px_rgba(5,46,22,0.2)]">
                <div className="bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] p-6 text-white sm:p-7">
                  <div className="flex items-start gap-4">
                    <div className="shrink-0">
                      <img
                        src="/images/developer-profile.webp"
                        alt="K. Vinay Reddy"
                        width={84}
                        height={84}
                        loading="lazy"
                        decoding="async"
                        className="h-20 w-20 rounded-2xl object-cover shadow-lg ring-4 ring-[#F5D27A]/80"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-[var(--font-stylish)] text-lg font-extrabold text-white">
                        K. Vinay Reddy, M.Sc. (Ag)
                      </h3>
                      <p className="mt-1 text-sm font-bold text-[#F5D27A]">
                        {t('Founder & Developer – AGRONIX', 'వ్యవస్థాపకుడు & డెవలపర్ – అగ్రోనిక్స్')}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                          <Leaf className="h-3 w-3" />
                          {t('Agricultural Professional', 'వ్యవసాయ నిపుణుడు')}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#F5D27A]/40 bg-[#D89B18]/20 px-2.5 py-0.5 text-[11px] font-bold text-[#F5D27A]">
                          <Zap className="h-3 w-3" />
                          {t('Technology Enthusiast', 'సాంకేతిక ప్రియుడు')}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="p-6">
                  <p className="text-xs leading-relaxed text-[#3E4E45] sm:text-sm">
                    {t(
                      'An agricultural science professional, researcher, government agricultural officer, and technology enthusiast with a multidisciplinary background spanning agricultural sciences, plant breeding, research, fertilizer marketing, agricultural administration, and digital application development.',
                      'వ్యవసాయ శాస్త్ర నిపుణుడు, పరిశోధకుడు, ప్రభుత్వ వ్యవసాయ అధికారి మరియు సాంకేతిక ప్రియుడు — వ్యవసాయ శాస్త్రం, మొక్కల పెంపకం, పరిశోధన, ఎరువుల మార్కెటింగ్, వ్యవసాయ పాలన మరియు డిజిటల్ అప్లికేషన్ డెవలప్‌మెంట్‌లో బహుళ నైపుణ్యం.'
                    )}
                  </p>

                  <div className="mt-4 flex items-center gap-2 rounded-xl bg-emerald-50/80 px-3 py-2.5 text-xs font-semibold text-[#0f4c29]">
                    <MapPin className="h-4 w-4 shrink-0 text-emerald-700" />
                    <span>{t('Mandal Agriculture Officer, Tiryani, Kumurambheem Asifabad District, Telangana', 'మండల వ్యవసాయ అధికారి, తిర్యాణి, కొమరం భీమ్ ఆసిఫాబాద్ జిల్లా, తెలంగాణ')}</span>
                  </div>
                </div>
              </div>

              {/* Philosophy Card */}
              <div className="flex-1 rounded-2xl border border-[#E8D5A3] bg-[#FDF8EC] p-6 shadow-sm">
                <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#734C08]">
                  {t('Professional Philosophy', 'వృత్తిపరమైన దృక్పథం')}
                </h4>
                <p className="mt-2 text-xs leading-relaxed text-[#4F3B17] sm:text-sm">
                  {t(
                    'Technology should solve real problems encountered in everyday agricultural work. Digital tools should be easy to understand, accessible, and convenient to use. Applications should prioritize accuracy, data integrity, security, and consistent performance.',
                    'సాంకేతికత రోజువారీ వ్యవసాయ క్షేత్రస్థాయి సమస్యలను పరిష్కరించాలి. డిజిటల్ సాధనాలు సులభంగా అర్థమయ్యేలా, అందరికీ అందుబాటులో ఉండేలా ఉండాలి. అప్లికేషన్లు ఖచ్చితత్వం, డేటా సమగ్రత, భద్రత మరియు స్థిరమైన పనితీరుకు అత్యున్నత ప్రాధాన్యత ఇవ్వాలి.'
                  )}
                </p>
              </div>
            </div>

            {/* Right Column: Journey Timeline */}
            <div className="flex flex-col lg:col-span-7">
              <div className="flex flex-1 flex-col gap-5">
                {/* Academic Journey */}
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#166534] to-[#0a4f2d] text-white shadow-sm">
                      <BookOpen className="h-4 w-4" />
                    </div>
                    <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#112119]">
                      {t('Academic Journey', 'విద్యా ప్రస్థానం')}
                    </h4>
                  </div>
                  <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-slate-200">
                    <div className="relative">
                      <div className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-4 ring-emerald-50" />
                      <p className="text-xs font-bold text-[#112119] sm:text-sm">
                        {t('Bachelor of Science in Agriculture (B.Sc. Agriculture)', 'బ్యాచిలర్ ఆఫ్ సైన్స్ ఇన్ అగ్రికల్చర్')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4B5D52]">
                        {t(
                          'Dr. Balasaheb Sawant Konkan Krishi Vidyapeeth — First Class with Distinction',
                          'డా. బాలాసాహెబ్ సావంత్ కొంకణ్ కృషి విద్యాపీఠం — ఫస్ట్ క్లాస్ విత్ డిస్టింక్షన్'
                        )}
                      </p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#D89B18] ring-4 ring-amber-50" />
                      <p className="text-xs font-bold text-[#112119] sm:text-sm">
                        {t('Master of Science in Agriculture — Genetics & Plant Breeding', 'మాస్టర్ ఆఫ్ సైన్స్ ఇన్ అగ్రికల్చర్ — జెనెటిక్స్ & ప్లాంట్ బ్రీడింగ్')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4B5D52]">
                        {t(
                          'Professor Jayashankar Telangana Agricultural University (PJTSAU) — ICAR NET Qualified, AIR 41',
                          'ప్రొఫెసర్ జయశంకర్ తెలంగాణ వ్యవసాయ విశ్వవిద్యాలయం (PJTSAU) — ICAR NET అర్హత, AIR 41'
                        )}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Career Timeline */}
                <div className="flex-1 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm">
                  <div className="mb-4 flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#E6AA24] to-[#B77F14] text-white shadow-sm">
                      <Briefcase className="h-4 w-4" />
                    </div>
                    <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#112119]">
                      {t('Professional Experience', 'వృత్తి అనుభవం')}
                    </h4>
                  </div>
                  <div className="relative space-y-4 pl-5 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-px before:bg-slate-200">
                    <div className="relative">
                      <div className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-600 ring-4 ring-emerald-50" />
                      <p className="text-xs font-bold text-[#112119] sm:text-sm">
                        {t('ICAR – Indian Institute of Maize Research (IIMR)', 'ICAR – భారతీయ మొక్కజొన్న పరిశోధనా సంస్థ (IIMR)')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4B5D52]">
                        {t('One Year — Maize Research & Crop Improvement', 'ఒక సంవత్సరం — మొక్కజొన్న పరిశోధన & పంట మెరుగుదల')}
                      </p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full bg-blue-600 ring-4 ring-blue-50" />
                      <p className="text-xs font-bold text-[#112119] sm:text-sm">
                        {t('National Fertilizers Limited (NFL)', 'నేషనల్ ఫెర్టిలైజర్స్ లిమిటెడ్ (NFL)')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4B5D52]">
                        {t('One Year — Management Trainee (Marketing)', 'ఒక సంవత్సరం — మేనేజ్‌మెంట్ ట్రైనీ (మార్కెటింగ్)')}
                      </p>
                    </div>
                    <div className="relative">
                      <div className="absolute -left-5 top-1.5 h-2.5 w-2.5 rounded-full bg-[#D89B18] ring-4 ring-amber-50" />
                      <p className="text-xs font-bold text-[#112119] sm:text-sm">
                        {t('Mandal Agriculture Officer (MAO)', 'మండల వ్యవసాయ అధికారి (MAO)')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#4B5D52]">
                        {t('Department of Agriculture, Government of Telangana — Current Posting: Tiryani Mandal', 'వ్యవసాయ శాఖ, తెలంగాణ ప్రభుత్వం — ప్రస్తుత పోస్టింగ్: తిర్యాణి మండలం')}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Technical Skills — Full Width */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-sm lg:col-span-12">
              <div className="mb-4 flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#166534] to-[#0a4f2d] text-white shadow-sm">
                  <Zap className="h-4 w-4" />
                </div>
                <h4 className="font-[var(--font-stylish)] text-sm font-extrabold text-[#112119]">
                  {t('Technical Expertise', 'సాంకేతిక నైపుణ్యం')}
                </h4>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  {
                    role: 'Frontend Engineering',
                    stack: 'React 18 · TypeScript · Tailwind CSS',
                    icon: Code2,
                    accent: 'emerald' as const,
                  },
                  {
                    role: 'Backend & Database',
                    stack: 'Supabase · PostgreSQL · pgvector',
                    icon: Database,
                    accent: 'gold' as const,
                  },
                  {
                    role: 'Offline-First PWA',
                    stack: 'Vite · Service Workers · Local Sync',
                    icon: Smartphone,
                    accent: 'emerald' as const,
                  },
                  {
                    role: 'Cloud & Edge Infra',
                    stack: 'Cloudflare Workers · R2 · Vercel',
                    icon: Globe,
                    accent: 'gold' as const,
                  },
                  {
                    role: 'AI & Knowledge RAG',
                    stack: 'LLM Pipelines · Hybrid Vector Search',
                    icon: Sparkles,
                    accent: 'emerald' as const,
                  },
                  {
                    role: 'Document Automation',
                    stack: 'Statutory PDFs · DOCX · Excel Exports',
                    icon: FileCheck,
                    accent: 'gold' as const,
                  },
                ].map((skill) => {
                  const SkillIcon = skill.icon;
                  const isGold = skill.accent === 'gold';
                  return (
                    <div
                      key={skill.role}
                      className={`group flex items-start gap-3 rounded-xl border bg-[#f8faf8] p-3.5 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm ${
                        isGold
                          ? 'border-[#E8D5A3]/70 hover:border-[#D89B18]/60'
                          : 'border-emerald-900/10 hover:border-emerald-600/40'
                      }`}
                    >
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg shadow-sm ${
                          isGold
                            ? 'bg-[#FDF6E3] text-[#9A6A14] ring-1 ring-[#D89B18]/25'
                            : 'bg-emerald-50 text-[#0f4c29] ring-1 ring-emerald-700/15'
                        }`}
                      >
                        <SkillIcon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#112119]">
                          {skill.role}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium leading-snug text-[#4B5D52]">
                          {skill.stack}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Vision Statement */}
          <div className="relative mt-10 overflow-hidden rounded-3xl border border-[#E6D5A7] bg-gradient-to-br from-white via-[#FFFDF6] to-[#F4FBF6] p-8 shadow-[0_18px_40px_-24px_rgba(5,46,22,0.18)] sm:p-10">
            <img
              src="/images/vision-banner.webp"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-65"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-white/45 to-[#F4FBF6]/55"
            />
            <div className="relative mx-auto max-w-3xl text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E6AA24] to-[#B77F14] text-white shadow-md">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="font-[var(--font-stylish)] text-xl font-extrabold text-[#0f4c29] sm:text-2xl">
                {t('The Vision Behind AGRONIX', 'అగ్రోనిక్స్ వెనుక దృక్పథం')}
              </h3>
              <p className="mt-4 font-serif text-sm leading-relaxed text-[#2C3E34] sm:text-base">
                {t(
                  'To make agricultural administration smarter, more efficient, accessible, and technology-driven. Technology should not complicate agricultural work — it should simplify processes, reduce repetitive efforts, improve accessibility, and empower the people working at the grassroots level.',
                  'వ్యవసాయ పరిపాలనను మరింత సమర్థవంతంగా, సాంకేతిక ఆధారితంగా మరియు అందరికీ అందుబాటులో ఉండేలా తీర్చిదిద్దడం. సాంకేతికత వ్యవసాయ పనులను క్లిష్టతరం చేయకూడదు — ప్రక్రియలను సులభతరం చేయాలి, పునరావృత శ్రమను తగ్గించాలి, సేవలను చేరువ చేయాలి మరియు క్షేత్రస్థాయి సిబ్బంది, రైతులకు నిజమైన సాధికారతను అందించాలి.'
                )}
              </p>
              <p className="mt-4 text-xs font-extrabold tracking-wide text-[#9A6A14]">
                {t('— K. Vinay Reddy, M.Sc. (Ag.)', '— కె. వినయ్ రెడ్డి, M.Sc. (Ag.)')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ──────────────── Call to Action Banner ──────────────── */}
      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-emerald-900/15 bg-gradient-to-br from-[#042112] via-[#063b22] to-[#0a4f2d] px-6 py-12 text-center text-white shadow-[0_24px_56px_-22px_rgba(4,33,18,0.45)] sm:px-10">
            <img
              src="/images/cotton.webp"
              alt=""
              aria-hidden="true"
              loading="lazy"
              decoding="async"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-40"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#042112]/85 via-[#063b22]/70 to-[#042112]/85"
            />
            <div className="relative">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E6AA24] to-[#B77F14] text-[#042112] shadow-lg">
                <Tractor className="h-7 w-7" />
              </div>

              <h2 className={`font-[var(--font-stylish)] text-2xl font-extrabold text-white sm:text-3xl ${language === 'te' ? 'leading-snug tracking-normal' : 'tracking-tight'}`}>
                {t('Ready to Experience Modern Agricultural Management?', 'ఆధునిక వ్యవసాయ పరిపాలనా వేదికను ప్రారంభించడానికి సిద్ధమా?')}
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm text-emerald-50/90">
                {t(
                  'Sign in with your officer credentials or dealer phone number to access all portal tools.',
                  'అన్ని పోర్టల్ సాధనాలను ఉపయోగించుకోవడానికి మీ అధికారి వివరాలు లేదా డీలర్ మొబైల్ నంబర్‌తో లాగిన్ అవ్వండి.'
                )}
              </p>

              <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => navigate('/login')}
                  className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#E6AA24] to-[#C8880E] px-7 py-3.5 text-sm font-extrabold text-[#042112] shadow-[0_14px_28px_-10px_rgba(216,155,24,0.65)] transition hover:from-[#F2B935] hover:to-[#D89B18] active:scale-[0.98]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{t('Direct to Login Page', 'నేరుగా లాగిన్ అవ్వండి')}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/register')}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-7 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition hover:border-[#F5D27A]/60 hover:bg-white/20"
                >
                  <span>{t('Register as New Officer', 'కొత్త అధికారిగా నమోదు చేసుకోండి')}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
      </main>

      {/* ──────────────── Deep Forest Footer ──────────────── */}
      <footer className="bg-[#042112] px-4 pb-10 pt-12 text-emerald-50/85 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {/* Brand column */}
            <div className="space-y-3 sm:col-span-2">
              <div className="flex items-center gap-2.5">
                <PortalLogo size="md" />
                <div>
                  <span className="agronix-wordmark block text-base font-extrabold tracking-[0.04em]">
                    {language === 'te' ? (
                      <span className="agronix-letter text-white" aria-hidden="true">{t('Agronix', 'అగ్రోనిక్స్')}</span>
                    ) : (
                      splitGraphemes(t('Agronix', 'Agronix')).map((ch, i) => (
                        <span key={i} className="agronix-letter text-white" style={{ animationDelay: `${i * 35}ms` }} aria-hidden="true">{ch}</span>
                      ))
                    )}
                    <span className="sr-only">{t('Agronix', 'అగ్రోనిక్స్')}</span>
                  </span>
                  <p className="text-[11px] font-semibold text-[#F5D27A]">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </p>
                </div>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-emerald-100/75">
                {t(
                  'An integrated governance and precision agriculture platform supporting Agriculture Officers, Input Retailers, and Farmers. Built with offline-first PWA architecture and enterprise security.',
                  'వ్యవసాయ అధికారులు, డీలర్లు మరియు రైతులకు సహాయపడే సమగ్ర పాలన మరియు శాస్త్రీయ వ్యవసాయ వేదిక. ఆఫ్‌లైన్-ఫస్ట్ PWA సాంకేతికతతో భద్రంగా రూపొందించబడింది.'
                )}
              </p>
              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                <MapPin className="h-3.5 w-3.5" />
                {t('Kumurambheem Asifabad District', 'కొమరం భీమ్ ఆసిఫాబాద్ జిల్లా')}
              </p>
            </div>

            {/* Quick Links */}
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#F5D27A]">
                {t('Quick Tools', 'త్వరిత సాధనాలు')}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs font-medium">
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/fertilizer-calculator' : '/login')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('Fertilizer Calculator', 'ఎరువుల కాలిక్యులేటర్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/crop-doctor' : '/login')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('Crop Doctor Diagnostics', 'క్రాప్ డాక్టర్ వ్యాధి నిర్ధారణ')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/agrochemicals' : '/login')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('CIBRC Database', 'CIBRC డేటాబేస్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate(user ? '/officer-toolkit/acts-and-orders' : '/login')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('Acts & Ready Reckoners', 'చట్టాలు & రెడీ రెకనర్')}
                  </button>
                </li>
              </ul>
            </div>

            {/* Portal Access */}
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#F5D27A]">
                {t('Portal Sign In', 'పోర్టల్ ప్రవేశం')}
              </p>
              <ul className="mt-3 space-y-2.5 text-xs font-medium">
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="cursor-pointer font-bold text-white transition hover:text-[#F5D27A] hover:underline">
                    {t('Officer Sign In →', 'అధికారుల లాగిన్ →')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/login')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('Dealer Portal Sign In', 'డీలర్ పోర్టల్ లాగిన్')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/register')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('New Officer Sign Up', 'కొత్త అధికారి నమోదు')}
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => navigate('/forgot-password')} className="cursor-pointer font-semibold text-emerald-50/90 transition hover:text-[#F5D27A] hover:underline">
                    {t('Reset Password', 'పాస్‌వర్డ్ రీసెట్')}
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-white/15 pt-6 text-center text-xs text-emerald-100/75">
            <div className="mx-auto inline-flex rounded-full bg-white/95 px-4 py-1 shadow-md [&>div]:mt-0">
              <OfficialChannelsSidebar inline />
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold">
              <button type="button" onClick={() => navigate('/disclaimer')} className="cursor-pointer text-emerald-100 transition hover:text-[#F5D27A] hover:underline">
                {t('Disclaimer', 'నిరాకరణ')}
              </button>
              <span className="text-white/30">&bull;</span>
              <button type="button" onClick={() => navigate('/privacy-policy')} className="cursor-pointer text-emerald-100 transition hover:text-[#F5D27A] hover:underline">
                {t('Privacy Policy', 'గోప్యతా విధానం')}
              </button>
              <span className="text-white/30">&bull;</span>
              <button type="button" onClick={() => navigate('/terms-conditions')} className="cursor-pointer text-emerald-100 transition hover:text-[#F5D27A] hover:underline">
                {t('Terms & Conditions', 'నిబంధనలు & షరతులు')}
              </button>
              <span className="text-white/30">&bull;</span>
              <button type="button" onClick={() => navigate('/security-trust')} className="cursor-pointer text-emerald-100 transition hover:text-[#F5D27A] hover:underline">
                {t('Security & Trust', 'భద్రత & నమ్మకం')}
              </button>
            </div>
            <p className="mt-3 text-emerald-50/85">
              &copy; 2026 {t('Agronix', 'అగ్రోనిక్స్')}, {t('All Rights Reserved.', 'సర్వ హక్కులు ప్రత్యేకించబడ్డాయి.')}
            </p>
            <p className="mt-1 text-[11px] text-emerald-200/70">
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

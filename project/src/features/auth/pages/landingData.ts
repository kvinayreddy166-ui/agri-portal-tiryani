import {
  BookOpen, Calculator, ClipboardCheck, Database, FileCheck, FlaskConical,
  Globe, Scale, ShieldCheck, Smartphone, Sprout, Stethoscope,
  Users, Zap, type LucideIcon,
} from 'lucide-react';

/* ─────────── Landing page content (verbatim from the original page) ─────────── */

export const STATS = [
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

export const MODULE_HIGHLIGHTS: ModuleHighlight[] = [
  {
    icon: ClipboardCheck,
    title: 'Statutory Inspection & Compliance',
    titleTe: 'చట్టబద్ధమైన తనిఖీ & అనువర్తనం',
    desc: 'Instant digital inspection for Seed, Fertilizer & Pesticide dealers. Issue stop-sale notices, Form VIII & Form J seizure orders with cloud backup.',
    descTe: 'విత్తన, ఎరువుల & పురుగుమందుల డీలర్ల తనిఖీలు, స్టాప్ సేల్ ఆర్డర్లు, ఫారం VIII & J రికార్డులను నిర్వహించండి.',
    badge: 'Statutory',
    badgeTe: 'చట్టబద్ధం',
    badgeColor: 'emerald',
    route: '/officer-toolkit/inspection-enforcement',
  },
  {
    icon: FlaskConical,
    title: 'Agrochemicals Database',
    titleTe: 'వ్యవసాయ రసాయనాల భాండాగారం',
    desc: 'Exhaustive repository of fertilizers, insecticides, fungicides & herbicides with fertilizer standards, active formulations, and pre-harvest intervals.',
    descTe: 'ఎరువులు, పురుగుమందులు, శిలీంద్రనాశినులు & కలుపు మందుల సాంకేతిక ప్రమాణాలు, క్రియాశీల రసాయనాలు మరియు మోతాదులు.',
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

export const ECOSYSTEM_TABS = [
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


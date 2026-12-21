import {
  LayoutDashboard, PackageCheck, UsersRound,
  Archive, BarChart3, Tractor, ScrollText,
  FolderOpen, Database, BookOpen, CalendarDays,
  Phone, FileCheck, Files, Users,
  ClipboardCheck, FlaskConical, Calculator, Stethoscope, Scale,
  Globe, Store, Building2, MessageSquarePlus, MessageSquareWarning, Package, type LucideIcon,
} from 'lucide-react';
import { normalizeOfficerDesignation } from '../../features/officers-toolkit/services/officerJurisdictionService';

export interface ModuleMenuItem {
  id: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  officerAccess?: boolean;
  /** Hidden from admin users — admins use the dedicated admin console instead. */
  adminHidden?: boolean;
  hidden?: boolean;
  desc: string;
  descTe: string;
}

export const MODULE_MENU_ITEMS: ModuleMenuItem[] = [
  // Overview
  { id: 'stock-analytics', label: 'Command Center', icon: PackageCheck, adminOnly: true, desc: 'Live stock, receipts and sales command view', descTe: 'లైవ్ స్టాక్, రసీట్లు & అమ్మకాల కమాండ్ వీక్షణ' },
  { id: 'supervisor-dashboard', label: 'QC Dashboard', icon: Building2, adminOnly: true, officerAccess: true, desc: 'District / Division / Mandal compliance scorecard and backfill sync', descTe: 'జిల్లా / డివిజన్ / మండల స్కోర్‌కార్డ్ & బ్యాక్‌ఫిల్ సింక్' },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, hidden: true, desc: 'Your daily overview and quick actions', descTe: 'మీ రోజువారీ అవలోకనం & త్వరిత చర్యలు' },
  { id: 'analytics', label: 'Reports', icon: BarChart3, adminOnly: true, desc: 'Portal reports and analytics', descTe: 'పోర్టల్ నివేదికలు & విశ్లేషణలు' },

  // Quality Control
  { id: 'acts-and-orders', label: 'Acts & Orders', icon: Scale, desc: 'Acts, rules, orders and ready reckoners', descTe: 'చట్టాలు, నిబంధనలు, ఉత్తర్వులు & రెడీ రెకనర్లు' },
  { id: 'forms-library', label: 'Forms & Library', icon: FolderOpen, desc: 'Statutory forms and document library', descTe: 'చట్టబద్ధ ఫారాలు & పత్ర లైబ్రరీ' },
  { id: 'inspection-enforcement', label: 'Inspection & Compliance', icon: ClipboardCheck, desc: 'Dealer inspections and compliance hub', descTe: 'డీలర్ తనిఖీలు & అనువర్తనం హబ్' },
  { id: 'license-services', label: 'License Desk', icon: FileCheck, desc: 'License applications and services', descTe: 'లైసెన్స్ దరఖాస్తులు & సేవలు' },
  { id: 'forms', label: 'Smart Sampling', icon: Files, desc: 'Sampling plans and smart sampling tools', descTe: 'సాంప్లింగ్ ప్లాన్‌లు & స్మార్ట్ సాంప్లింగ్ టూల్స్' },

  // Field Advisories
  { id: 'agrochemicals', label: 'CIBRC Database', icon: FlaskConical, desc: 'CIB&RC approved pesticides & seed recommendations', descTe: 'CIB&RC ఆమోదించిన పురుగుమందులు & విత్తన సిఫార్సులు' },
  { id: 'agri-inputs', label: 'Agri Inputs', icon: Package, desc: 'Company-wise seeds, fertilizers & pesticides catalogue with MRP', descTe: 'కంపెనీల వారీగా విత్తనాలు, ఎరువులు & పురుగుమందుల జాబితా — MRP' },
  { id: 'crop-doctor', label: 'Crop Doctor', icon: Stethoscope, desc: 'Diagnose crop problems and get remedies', descTe: 'పంట సమస్యలను నిర్ధారించండి & మందులు పొందండి' },
  { id: 'farm-calculators', label: 'Farm Calculators', icon: Calculator, desc: 'Area, fertilizer, seed and profit calculators', descTe: 'ఎకరాల, ఎరువు, విత్తనం & లాభ కాలిక్యులేటర్లు' },

  // Field Operations & Officer Administration
  { id: 'dealers', label: 'Dealers Directory', icon: UsersRound, adminOnly: true, officerAccess: true, desc: 'Registered dealers and contact details', descTe: 'నమోదిత డీలర్లు & సంప్రదింపు వివరాలు' },
  { id: 'dealer-management', label: 'Dealer Management', icon: Store, adminOnly: true, desc: 'Add and manage dealers registered by officers', descTe: 'అధికారులు నమోదు చేసిన డీలర్లను జోడించండి & నిర్వహించండి' },
  { id: 'farm-mechanization', label: 'Farm Mechanization', icon: Tractor, adminOnly: true, desc: 'Machinery subsidy and mechanization info', descTe: 'యంత్రాల & యాంత్రీకరణ సమాచారం' },
  { id: 'farmer-database', label: 'Farmer Database', icon: Database, adminOnly: true, desc: 'Farmer records and registry', descTe: 'రైతు రికార్డులు & రిజిస్ట్రీ' },
  { id: 'officer-contacts', label: 'Officer Contacts', icon: Phone, desc: 'Directory of agriculture officers', descTe: 'వ్యవసాయ అధికారి డైరెక్టరీ' },
  { id: 'tour-diary', label: 'Tour Diary', icon: CalendarDays, desc: 'Daily field tour logs and visits', descTe: 'రోజువారీ ఫీల్డ్ టూర్ లాగ్‌లు & సందర్శనలు' },

  // Knowledge & Resources
  { id: 'gos-circulars', label: 'GOs & Circulars', icon: ScrollText, desc: 'Government orders and circulars', descTe: 'ప్రభుత్వ ఉత్తర్వులు & సర్క్యులర్లు' },
  { id: 'government-portals', label: 'Government Portals', icon: Globe, desc: 'Links to official government portals', descTe: 'అధికారిక ప్రభుత్వ పోర్టళ్ళ లింక్‌లు' },
  { id: 'knowledge', label: 'Knowledge Base', icon: BookOpen, adminOnly: true, officerAccess: true, desc: 'AI assistant over official agri documents', descTe: 'అధికారిక వ్యవసాయ పత్రాలపై AI అసిస్టెంట్' },
  { id: 'feedback', label: 'Feedback & Suggestions', icon: MessageSquarePlus, adminHidden: true, desc: 'Report issues, request features and track your tickets', descTe: 'సమస్యలు నివేదించండి, ఫీచర్లు అభ్యర్థించండి & టికెట్లు ట్రాక్ చేయండి' },

  // Records & Admin
  { id: 'file-directory', label: 'Document Repository', icon: FolderOpen, adminOnly: true, desc: 'Uploaded documents and files', descTe: 'అప్‌లోడ్ చేసిన పత్రాలు & ఫైళ్లు' },
  { id: 'excel', label: 'Office Records', icon: Archive, adminOnly: true, desc: 'Excel uploads and office records', descTe: 'ఎక్స్‌ల్స్ అప్‌లోడ్‌లు & కార్యాలయ రికార్డులు' },
  { id: 'officer-records', label: 'Downloads', icon: Archive, desc: 'Your archived documents and cloud storage', descTe: 'మీ ఆర్కైవ్ చేసిన పత్రాలు & క్లౌడ్ నిల్వ' },
  { id: 'user-management', label: 'User Management', icon: Users, adminOnly: true, desc: 'Manage registered officer accounts', descTe: 'నమోదిత అధికారి ఖాతాలను నిర్వహించండి' },
  { id: 'feedback-admin', label: 'Feedback Admin', icon: MessageSquareWarning, adminOnly: true, desc: 'Manage and respond to user feedback', descTe: 'వినియోగదారు ఫీడ్‌బ్యాక్‌ను నిర్వహించండి & ప్రతిస్పందించండి' },
];

// Admin-only modules hidden even from the full-access officer
// (agofficetiryani@gmail.com) — management consoles stay admin-only.
const ELEVATED_OFFICER_HIDDEN = new Set(['dealer-management', 'user-management', 'farm-mechanization', 'feedback-admin', 'file-directory', 'excel', 'knowledge']);

// Modules moved off the admin dashboard — visible to the elevated officer only.
const ADMIN_HIDDEN = new Set(['analytics', 'dealers']);

export function getOfficerConfigurableModules(): ModuleMenuItem[] {
  return MODULE_MENU_ITEMS.filter((item) => {
    if (item.hidden) return false;
    if (item.id === 'user-management') return false;
    return true;
  });
}

export function getVisibleModuleItems(
  isAdminUser: boolean,
  isOfficerUser = false,
  isElevatedOfficerUser = false,
  officerDesignation?: string | null,
  hiddenModulesByRole?: Record<string, string[]> | null
) {
  const roleKey = normalizeOfficerDesignation(officerDesignation);
  const hasExplicitRoleRule =
    Boolean(hiddenModulesByRole) &&
    roleKey !== 'UNKNOWN' &&
    Object.prototype.hasOwnProperty.call(hiddenModulesByRole, roleKey);
  const roleHiddenSet = hasExplicitRoleRule
    ? new Set(hiddenModulesByRole?.[roleKey] || [])
    : null;
  const isAeo = !isAdminUser && !isElevatedOfficerUser && roleKey === 'AEO';
  return MODULE_MENU_ITEMS.filter((item) => {
    if (item.hidden) return false;
    if (item.adminHidden && isAdminUser) return false;
    if (!isAdminUser && !isElevatedOfficerUser) {
      if (roleHiddenSet && roleHiddenSet.has(item.id)) return false;
      if (!hasExplicitRoleRule && isAeo && item.id === 'supervisor-dashboard') return false;
    }
    if (isElevatedOfficerUser) {
      return !ELEVATED_OFFICER_HIDDEN.has(item.id);
    }
    // Modules moved off admin — officers may still reach them via officerAccess.
    if (ADMIN_HIDDEN.has(item.id)) {
      return item.officerAccess === true && isOfficerUser && !isAdminUser;
    }
    if (!item.adminOnly) return true;
    if (isAdminUser) return true;
    return item.officerAccess === true && isOfficerUser;
  });
}

export function moduleSections(items: ModuleMenuItem[], t: (key: string, telugu: string) => string) {
  const sections = [
    {
      title: t('Overview', 'అవలోకనం'),
      ids: ['stock-analytics', 'supervisor-dashboard', 'dashboard', 'analytics'],
    },
    {
      title: t('Quality Control', 'నాణ్యత నియంత్రణ'),
      ids: ['acts-and-orders', 'forms-library', 'inspection-enforcement', 'license-services', 'forms'],
    },
    {
      title: t('Field Advisories', 'ఫీల్డ్ సలహాలు'),
      ids: ['agrochemicals', 'agri-inputs', 'crop-doctor', 'farm-calculators'],
    },
    {
      title: t('Field Operations', 'ఫీల్డ్ కార్యకలాపాలు'),
      ids: ['dealers', 'farm-mechanization', 'farmer-database', 'officer-contacts', 'tour-diary'],
    },
    {
      title: t('Knowledge & Resources', 'జ్ఞానం & వనరులు'),
      ids: ['gos-circulars', 'government-portals', 'knowledge', 'feedback'],
    },
    {
      title: t('Records & Files', 'రికార్డులు & ఫైళ్లు'),
      ids: ['file-directory', 'excel', 'officer-records'],
    },
    {
      title: t('Administration', 'నిర్వహణ'),
      ids: ['user-management', 'dealer-management', 'feedback-admin'],
    },
  ];

  const itemById = new Map(items.map((item) => [item.id, item]));
  const used = new Set<string>();
  const grouped = sections
    .map((section) => {
      const sectionItems = section.ids
        .map((id) => itemById.get(id))
        .filter((item): item is ModuleMenuItem => Boolean(item))
        .sort((a, b) => a.label.localeCompare(b.label));
      sectionItems.forEach((item) => used.add(item.id));
      return { title: section.title, items: sectionItems };
    })
    .filter((section) => section.items.length > 0);

  const remaining = items
    .filter((item) => !used.has(item.id))
    .sort((a, b) => a.label.localeCompare(b.label));
  if (remaining.length) grouped.push({ title: t('More', 'మరిన్ని'), items: remaining });
  return grouped;
}

export function translateMenu(label: string) {
  const labels: Record<string, string> = {
    Overview: 'అవలోకనం',
    'Quality Control': 'నాణ్యత నియంత్రణ',
    'Field Advisories': 'ఫీల్డ్ సలహాలు',
    'Field Operations': 'ఫీల్డ్ కార్యకలాపాలు',
    'Knowledge & Resources': 'జ్ఞానం & వనరులు',
    'Records & Files': 'రికార్డులు & ఫైళ్లు',
    Administration: 'నిర్వహణ',
    More: 'మరిన్ని',
    Dashboard: 'డ్యాష్‌బోర్డ్',
    'Command Center': 'కమాండ్ సెంటర్',
    'QC Dashboard': 'క్యూసీ డ్యాష్‌బోర్డ్',
    'Stock Analytics': 'స్టాక్ విశ్లేషణలు',
    'Stock Receipts & Sales': 'స్టాక్ రసీట్లు & అమ్మకాలు',
    'Stock Inventory': 'స్టాక్ ఇన్వెంటరీ',
    'My Stock Entry': 'నా స్టాక్ ఎంట్రీ',
    'Dealers Directory': 'డీలర్ల డైరెక్టరీ',
    'Dealer Management': 'డీలర్ నిర్వహణ',
    'Dealer Stock Tracking': 'డీలర్ స్టాక్ ట్రాకింగ్',
    'Farmer Database': 'రైతుల డేటాబేస్',
    'Officer Toolkit': 'ఆఫీసర్ టూల్‌కిట్',
    'Downloads': 'డౌన్‌లోడ్‌లు',
    'Field Tools': 'క్షేత్ర పరికరాలు',
    'Field Tools Hub': 'క్షేత్ర పరికరాల హబ్',
    'Government Portals': 'ప్రభుత్వ పోర్టల్స్',
    'Smart Sampling': 'స్మార్ట్ సాంప్లింగ్',
    'Forms & Library': 'ఫారాలు & లైబ్రరీ',
    'Farm Calculators': 'వ్యవసాయ కాలిక్యులేటర్లు',
    'Fertilizer Calculator': 'ఎరువుల కాలిక్యులేటర్',
    'Acts & Orders': 'చట్టాలు & ఉత్తర్వులు',
    'Seed Rate Calculator': 'విత్తన మోతాదు కాలిక్యులేటర్',
    'Plant Population Calculator': 'మొక్కల జనాభా కాలిక్యులేటర్',
    'Pesticide Calculator': 'పురుగుమందుల కాలిక్యులేటర్',
    'Area Calculator': 'ఎకరాల కాలిక్యులేటర్',
    'GOs & Circulars': 'జి.ఓ.లు & సర్క్యులర్లు',
    'CIBRC Database': 'CIBRC డేటాబేస్',
    'Agri Inputs': 'వ్యవసాయ ఇన్పుట్‌లు',
    'Farm Mechanization': 'వ్యవసాయ యాంత్రీకరణ',
    'Office Records': 'కార్యాలయ రికార్డులు',
    'Document Repository': 'పత్రాల భాండాగారం',
    'Tour Diary': 'టూర్ డైరీ',
    'Officer Contacts': 'అధికారుల పరిచయాలు',
    'License Desk': 'లైసెన్స్ డెస్క్',
    'Inspection & Compliance': 'తనిఖీ & అనువర్తనం',
    'Enforcement Tracker': 'ఎన్‌ఫోర్స్‌మెంట్ ట్రాకర్',
    'Crop Doctor': 'పంట డాక్టర్',
    'Knowledge Base': 'జ్ఞాన భాండాగారం',
    Reports: 'నివేదికలు',
    NFSM: 'ఎన్.ఎఫ్.ఎస్.ఎం',
    'State Seed Cell': 'రాష్ట్ర విత్తన కార్యాలయం',
    Seeds: 'విత్తనాలు',
    Pesticides: 'పురుగుమందులు',
    Fertilizers: 'ఎరువులు',
    Analytics: 'విశ్లేషణలు',
    Settings: 'సెట్టింగులు',
    'User Management': 'వినియోగదారు నిర్వహణ',
    'All Modules': 'అన్ని మాడ్యూల్‌లు',
    'Feedback & Suggestions': 'ఫీడ్‌బ్యాక్ & సూచనలు',
    'Feedback Admin': 'ఫీడ్‌బ్యాక్ నిర్వహణ',
  };
  return labels[label] ?? label;
}

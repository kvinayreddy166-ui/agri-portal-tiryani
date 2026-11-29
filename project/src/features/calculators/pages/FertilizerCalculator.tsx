import React, { useEffect, useMemo, useState } from 'react';
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CreditCard,
  FileText,
  FlaskConical,
  Hash,
  Info,
  Leaf,
  MapPin,
  Maximize2,
  Package,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Trash2,
  User,
  Wheat,
} from 'lucide-react';
import { ModulePageHeader } from '../../../shared/components/ui/ModulePageHeader';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../shared/lib/supabase';
import { applyDeterministicPdfMetadata } from '../../../shared/lib/pdfDeterministic';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { BackButton } from '../../../shared/components/ui/BackButton';
import { LanguageToggle } from '../../../shared/components/ui/LanguageToggle';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { repairTeluguRecord, repairTeluguText } from '../../../shared/utils/textRepair';
import {
  DEFAULT_GRADES,
  DEFAULT_RECOMMENDATIONS,
  DEFAULT_SPLIT,
  type CropRecommendation,
  type FertilizerGrade,
  type SplitDose,
} from '../lib/fertilizerCalculatorData';
import {
  calculateFertilizers,
  emptyNutrients,
  gradeComposition,
  numberValue,
  round,
  visibleNutrientKeys,
  type Nutrients,
} from '../engine/fertilizerEngine';
import { loadFertilizerGrades } from '../engine/useFertilizerGrades';

type FertilizerResult = {
  grade: FertilizerGrade;
  kg: number;
  bags: number;
  supplied: Nutrients;
};

type SplitFertilizerPlanRow = {
  dose: SplitDose;
  nutrients: Nutrients;
  calculation: ReturnType<typeof calculateFertilizers>;
};

type FarmerDetails = {
  farmerName: string;
  village: string;
  ppbNumber: string;
  surveyNumber: string;
  mobileNumber: string;
  acreage: string;
};

function WhatsAppIcon({ className = '' }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={className} fill="currentColor">
      <path d="M16.03 3.2A12.73 12.73 0 0 0 5.11 22.5L3.7 28.8l6.45-1.52a12.74 12.74 0 1 0 5.88-24.08Zm0 2.34a10.4 10.4 0 1 1-5.08 19.47l-.4-.23-3.9.92.86-3.8-.25-.41A10.39 10.39 0 0 1 16.03 5.54Zm-4.3 5.12c-.22 0-.58.08-.88.42-.3.33-1.16 1.13-1.16 2.76 0 1.62 1.18 3.19 1.34 3.41.17.22 2.28 3.65 5.63 4.97 2.78 1.09 3.35.87 3.95.81.6-.05 1.95-.79 2.22-1.56.28-.77.28-1.43.2-1.57-.08-.14-.3-.22-.63-.39-.33-.16-1.95-.96-2.25-1.07-.3-.11-.52-.17-.74.16-.22.33-.85 1.07-1.04 1.29-.19.22-.38.25-.71.08-.33-.16-1.39-.51-2.64-1.63-.98-.87-1.64-1.95-1.83-2.28-.19-.33-.02-.51.14-.67.15-.15.33-.38.49-.57.16-.19.22-.33.33-.55.11-.22.06-.41-.03-.57-.08-.17-.74-1.79-1.02-2.45-.27-.64-.54-.55-.74-.56h-.64Z" />
    </svg>
  );
}

const AGRONOMIC_NOTES_EN = [
  'Apply 3-4 tons FYM per acre as basal application.',
  'Fertilizer recommendations should preferably be based on Soil Test Results.',
  'Split application of Nitrogen and Potash improves fertilizer use efficiency.',
  'Avoid fertilizer application before heavy rainfall.',
];

const AGRONOMIC_NOTES_TE = [
  'ఎకరానికి 3-4 టన్నుల పశువుల ఎరువును బేసల్ మోతాదుగా వేయాలి.',
  'ఎరువుల సిఫారసులు సాధ్యమైనంత వరకు మట్టి పరీక్ష ఫలితాల ఆధారంగా ఉండాలి.',
  'నత్రజని మరియు పొటాష్‌ను విడతల వారీగా వేయడం వల్ల ఎరువుల వినియోగ సామర్థ్యం మెరుగుపడుతుంది.',
  'భారీ వర్షానికి ముందు ఎరువులు వేయకండి.',
  'ఎరువులను తగిన తేమ ఉన్న సమయంలో వేయడం ఉత్తమం.',
];

const UI_LABELS = {
  en: {
    farmerDetails: 'Farmer Details (Optional)',
    farmerName: 'Farmer Name',
    village: 'Village',
    ppbNumber: 'PPB Number',
    surveyNumber: 'Survey Number',
    mobileNumber: 'Mobile Number',
    acreage: 'Acreage',
    optional: 'Optional',
    syncsWithCalculator: 'Syncs with calculator',
    mode1Simple: 'Mode 1: Simple',
    mode2Crop: 'Mode 2: Crop',
    requiredToFertilizer: 'Required to Fertilizer',
    bagsToNutrients: 'Bags to Nutrients',
    nitrogen: 'Nitrogen (N)',
    phosphorus: 'Phosphorus (P2O5)',
    potash: 'Potash (K2O)',
    crop: 'Crop',
    zone: 'Zone',
    season: 'Season',
    variety: 'Variety',
    area: 'Area',
    unit: 'Unit',
    acres: 'Acres',
    hectares: 'Hectares',
    guntas: 'Guntas',
    availableFertilizers: 'Available Fertilizers',
    default: 'Default',
    kgBag: 'kg bag',
    bags: 'Bags',
    liveCalculation: 'Live Calculation',
    reverseCalculation: 'Reverse Calculation',
    nSupplied: 'N supplied',
    pSupplied: 'P supplied',
    kSupplied: 'K supplied',
    nitrogenSupplied: 'Nitrogen supplied',
    phosphorusSupplied: 'Phosphorus supplied',
    potashSupplied: 'Potash supplied',
    fertilizer: 'Fertilizer',
    kg: 'Kg',
    balance: 'Balance',
    excess: 'Excess',
    supplied: 'Supplied',
    smartSplitDosePlanner: 'Smart Split Dose Planner - Fertilizer Quantities',
    target: 'Target',
    noFertilizerRequired: 'No fertilizer required in this split.',
    importantAgronomicNote: 'Important Agronomic Note',
    adminPanel: 'Admin Panel',
    fertilizerQuantityBreakdown: 'Fertilizer Quantity and Breakdown',
    savedSuccessfully: 'Saved successfully',
    saveCurrentCalculation: 'Save Current Calculation',
    storesCompleteInput: 'Stores complete input and output including dynamic nutrients.',
    saveCalculation: 'Save Calculation',
    saved: 'Saved:',
    agricultureUniversityRecommendation: 'Agriculture University recommendation for',
    perAcre: 'per acre. Current area requirement is calculated with the upper recommended dose:',
    allSources: 'All',
    popularCombos: 'Popular',
    complexGrades: 'Complex',
    straightGrades: 'Straight',
    cropDoseTitle: 'PJTSAU Recommended Dose',
    totalFieldRequirement: 'Total Field Requirement for',
    perAcreShort: 'Per Acre',
    quickPresets: 'Quick N-P-K Presets',
  },
  te: {
    farmerDetails: 'రైతు వివరాలు (ఐచ్ఛికం)',
    farmerName: 'రైతు పేరు',
    village: 'గ్రామం',
    ppbNumber: 'PPB నంబర్',
    surveyNumber: 'సర్వే నంబర్',
    mobileNumber: 'మొబైల్ నంబర్',
    acreage: 'విస్తీర్ణం',
    optional: 'ఐచ్ఛికం',
    syncsWithCalculator: 'కాలిక్యులేటర్‌తో సింక్',
    mode1Simple: 'మోడ్ 1: సింపుల్',
    mode2Crop: 'మోడ్ 2: పంట',
    requiredToFertilizer: 'అవసరం నుండి ఎరువులు',
    bagsToNutrients: 'బస్తాల నుండి పోషకాలు',
    nitrogen: 'నత్రజని (N)',
    phosphorus: 'భాస్వరం (P2O5)',
    potash: 'పొటాష్ (K2O)',
    crop: 'పంట',
    zone: 'ప్రాంతం',
    season: 'సీజన్',
    variety: 'రకం',
    area: 'విస్తీర్ణం',
    unit: 'యూనిట్',
    acres: 'ఎకరాలు',
    hectares: 'హెక్టార్లు',
    guntas: 'గుంటలు',
    availableFertilizers: 'అందుబాటులో ఉన్న ఎరువులు',
    default: 'డిఫాల్ట్',
    kgBag: 'కిలో బస్తా',
    bags: 'బస్తాలు',
    liveCalculation: 'లైవ్ కాలిక్యులేషన్',
    reverseCalculation: 'రివర్స్ కాలిక్యులేషన్',
    nSupplied: 'N సరఫరా',
    pSupplied: 'P సరఫరా',
    kSupplied: 'K సరఫరా',
    nitrogenSupplied: 'నత్రజని సరఫరా',
    phosphorusSupplied: 'భాస్వరం సరఫరా',
    potashSupplied: 'పొటాష్ సరఫరా',
    fertilizer: 'ఎరువు',
    kg: 'కిలో',
    balance: 'సమతుల్యత',
    excess: 'అధికం',
    supplied: 'సరఫరా',
    smartSplitDosePlanner: 'స్మార్ట్ స్ప్లిట్ డోస్ ప్లానర్ - ఎరువుల పరిమాణం',
    target: 'లక్ష్యం',
    noFertilizerRequired: 'ఈ స్ప్లిట్‌లో ఎరువులు అవసరం లేదు.',
    importantAgronomicNote: 'ముఖ్యమైన వ్యవసాయ సూచన',
    adminPanel: 'అడ్మిన్ ప్యానెల్',
    fertilizerQuantityBreakdown: 'ఎరువుల పరిమాణం మరియు వివరణ',
    savedSuccessfully: 'విజయవంతంగా సేవ్ చేయబడింది',
    saveCurrentCalculation: 'ప్రస్తుత కాలిక్యులేషన్‌ను సేవ్ చేయండి',
    storesCompleteInput: 'డైనమిక్ పోషకాలతో సహా పూర్తి ఇన్‌పుట్ మరియు అవుట్‌పుట్‌ను నిలువ చేస్తుంది.',
    saveCalculation: 'కాలిక్యులేషన్ సేవ్ చేయండి',
    saved: 'సేవ్ చేయబడింది:',
    agricultureUniversityRecommendation: 'వ్యవసాయ విశ్వవిద్యాలయ సిఫారసు',
    perAcre: 'ఎకరానికి. ప్రస్తుత విస్తీర్ణం అవసరం ఎగువ సిఫారసు మోతాదుతో లెక్కించబడింది:',
    allSources: 'అన్నీ',
    popularCombos: 'ప్రజాదరణ పొందినవి',
    complexGrades: 'కాంప్లెక్స్',
    straightGrades: 'స్ట్రెయిట్',
    cropDoseTitle: 'PJTSAU సిఫారసు చేసిన మోతాదు',
    totalFieldRequirement: 'మొత్తం పొలం అవసరం',
    perAcreShort: 'ఎకరానికి',
    quickPresets: 'శీఘ్ర N-P-K ప్రీసెట్లు',
  },
};

const PRESETS = [
  { label: '48:24:24', n: 48, p: 24, k: 24 },
  { label: '36:18:18', n: 36, p: 18, k: 18 },
  { label: '60:24:24', n: 60, p: 24, k: 24 },
  { label: '80:32:32', n: 80, p: 32, k: 32 },
  { label: '16:8:8', n: 16, p: 8, k: 8 },
  { label: '8:20:0', n: 8, p: 20, k: 0 },
];

function gradeKey(grade: FertilizerGrade) {
  return grade.id || grade.name;
}

function getAcres(areaValue: number, unit: string) {
  if (unit === 'hectares') return areaValue * 2.47105;
  if (unit === 'guntas') return areaValue / 40;
  return areaValue;
}

function areaUnitLabel(unit: string, language: 'en' | 'te') {
  const labels: Record<string, { en: string; te: string }> = {
    acres: { en: 'acres', te: 'ఎకరాలు' },
    hectares: { en: 'hectares', te: 'హెక్టార్లు' },
    guntas: { en: 'guntas', te: 'గుంటలు' },
  };
  return language === 'te' ? repairTeluguText(labels[unit]?.te || unit) : labels[unit]?.en || unit;
}

function formatSelectedArea(area: { value: number; unit: string }, language: 'en' | 'te') {
  return `${round(numberValue(area.value))} ${areaUnitLabel(area.unit, language)}`;
}

function formatNutrients(nutrients: Nutrients) {
  return visibleNutrientKeys(nutrients)
    .filter((nutrient) => numberValue(nutrients[nutrient]) > 0 || ['n', 'p', 'k'].includes(nutrient))
    .map((nutrient) => `${nutrient === 'p' ? 'P2O5' : nutrient === 'k' ? 'K2O' : nutrient.toUpperCase()} ${round(numberValue(nutrients[nutrient]))} kg`)
    .join(', ');
}

function compositionToText(composition?: Record<string, number>) {
  return Object.entries(composition || {})
    .filter(([key, value]) => !['n', 'p', 'k', 's'].includes(key) && numberValue(value) > 0)
    .map(([key, value]) => `${key}:${value}`)
    .join(', ');
}

function parseCompositionText(value: string) {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean)
    .reduce<Record<string, number>>((total, item) => {
      const [key, amount] = item.split(/[:=]/).map((part) => part.trim());
      if (key && numberValue(amount) > 0) total[key] = numberValue(amount);
      return total;
    }, {});
}

function formatFertilizerRows(results: FertilizerResult[]) {
  return results
    .filter((row) => row.kg > 0.01)
    .map((row) => `${row.grade.name}: ${round(row.kg)} kg (${round(row.bags)} bags)`);
}

type FertilizerReportInput = {
  language: 'en' | 'te';
  mode: 'simple' | 'crop';
  area: { value: number; unit: string };
  required: Nutrients;
  results: FertilizerResult[];
  supplied: Nutrients;
  balance: Nutrients;
  excess: Nutrients;
  selectedRecommendation: CropRecommendation;
  recommendationNutrients: Nutrients;
  splitPlan: SplitFertilizerPlanRow[];
  farmerDetails?: FarmerDetails;
};

function buildWhatsAppText(input: FertilizerReportInput) {
  const {
    language,
    mode,
    area,
    required,
    results,
    supplied,
    balance,
    excess,
    selectedRecommendation,
    recommendationNutrients,
    splitPlan,
    farmerDetails,
  } = input;

  const crop = recommendationCrop(selectedRecommendation);
  const perAcreNutrients = mode === 'crop'
    ? { n: selectedRecommendation.n, p: selectedRecommendation.p, k: selectedRecommendation.k }
    : required;
  const totalNutrients = mode === 'crop' ? recommendationNutrients : required;
  const fertilizerRows = results.filter((row) => row.kg > 0.01);
  const separator = '------------------------------';
  
  // Helper to format nutrient labels safely (always use English for chemical formulas)
  const formatNutrientLabel = (nutrient: string) => {
    if (nutrient === 'p') return 'P2O5';
    if (nutrient === 'k') return 'K2O';
    return nutrient.toUpperCase();
  };
  
  // Language-specific labels
  const labels = language === 'te' ? repairTeluguRecord({
    title: 'స్మార్ట్ ఎరువుల కాలిక్యులేటర్',
    subtitle: 'అగ్రోనిక్స్',
    farmerDetails: 'రైతు వివరాలు',
    farmer: 'రైతు',
    village: 'గ్రామం',
    ppb: 'పీపీబీ',
    surveyNo: 'సర్వే నంబర్',
    mobile: 'మొబైల్',
    farmerArea: 'రైతు ప్రాంతం',
    acre: 'ఎకరా',
    cropDetails: 'పంట వివరాలు',
    crop: 'పంట',
    season: 'సీజన్',
    zone: 'జోన్',
    variety: 'రకం',
    area: 'ప్రాంతం',
    customNutrientDose: 'కస్టమ్ న్యూట్రియంట్ డోస్',
    recommendedNutrients: 'ఎకరాకు సిఫార్సు చేసిన పోషకాలు',
    totalRequirement: 'మొత్తం అవసరం',
    fertilizerReq: 'ఎరువుల అవసరం',
    noFertilizer: 'ఎరువులు అవసరం లేదు',
    nutrientBalance: 'పోషకాల సమతుల్యత',
    supplied: 'అందించినది',
    balance: 'సమతుల్యత',
    excess: 'అదనపు',
    splitDosePlan: 'స్ప్లిట్ డోస్ ప్లాన్',
    target: 'లక్ష్యం',
    note: 'గమనిక',
    gypsum: 'జిప్సం',
    topDressing: 'టాప్ డ్రెస్సింగ్',
    noFertilizerSplit: 'ఈ స్ప్లిట్‌లో ఎరువులు అవసరం లేదు',
    importantNotes: 'ముఖ్యమైన వ్యవసాయ గమనికలు',
    generatedBy: 'తయారు చేసినవారు',
    officer: 'కె. వినయ్ రెడ్డి, ఎంఏఓ, తిర్యాని',
    mandal: 'తిర్యాని మండల్, కుమ్రం భీమ్ ఆసిఫాబాద్ జిల్లా',
    tryIt: 'దీనిని ప్రయత్నించండి:',
  }) : {
    title: 'Smart Fertilizer Calculator',
    subtitle: 'AGRONIX',
    farmerDetails: 'Farmer Details',
    farmer: 'Farmer',
    village: 'Village',
    ppb: 'PPB',
    surveyNo: 'Survey No',
    mobile: 'Mobile',
    farmerArea: 'Farmer area',
    acre: 'acre',
    cropDetails: 'Crop Details',
    crop: 'Crop',
    season: 'Season',
    zone: 'Zone',
    variety: 'Variety',
    area: 'Area',
    customNutrientDose: 'Custom nutrient dose',
    recommendedNutrients: 'Recommended Nutrients Per Acre',
    totalRequirement: 'Total Nutrient Requirement',
    fertilizerReq: 'Fertilizer Requirements',
    noFertilizer: 'No fertilizer required',
    nutrientBalance: 'Nutrient Balance',
    supplied: 'Supplied',
    balance: 'Balance',
    excess: 'Excess',
    splitDosePlan: 'Split Dose Plan',
    target: 'Target',
    note: 'Note',
    gypsum: 'Gypsum',
    topDressing: 'Top dressing',
    noFertilizerSplit: 'No fertilizer required in this split',
    importantNotes: 'Important Notes',
    generatedBy: 'Generated by',
    officer: 'K. Vinay Reddy, MAO, Tiryani',
    mandal: 'Tiryani Mandal, Kumram Bheem Asifabad District',
    tryIt: 'Try it at:',
  };
  
  const lines: string[] = [
    `*${labels.title}*`,
    `*${labels.subtitle}*`,
    separator,
  ];

  const farmerLines = [
    farmerDetails?.farmerName ? `${labels.farmer}: ${farmerDetails.farmerName}` : '',
    farmerDetails?.village ? `${labels.village}: ${farmerDetails.village}` : '',
    farmerDetails?.ppbNumber ? `${labels.ppb}: ${farmerDetails.ppbNumber}` : '',
    farmerDetails?.surveyNumber ? `${labels.surveyNo}: ${farmerDetails.surveyNumber}` : '',
    farmerDetails?.mobileNumber ? `${labels.mobile}: ${farmerDetails.mobileNumber}` : '',
    farmerDetails?.acreage ? `${labels.farmerArea}: ${farmerDetails.acreage} ${labels.acre}` : '',
  ].filter(Boolean);

  if (farmerLines.length) {
    lines.push(`*${labels.farmerDetails}*`, ...farmerLines, separator);
  }

  lines.push(
    `*${labels.cropDetails}*`,
    mode === 'crop' ? `${labels.crop}: ${crop}` : `${labels.crop}: ${labels.customNutrientDose}`,
    mode === 'crop' ? `${labels.season}: ${selectedRecommendation.season}` : '',
    mode === 'crop' ? `${labels.zone}: ${selectedRecommendation.zone}` : '',
    mode === 'crop' ? `${labels.variety}: ${selectedRecommendation.variety}` : '',
    `${labels.area}: ${formatSelectedArea(area, language)}`,
    separator,
    `*${labels.recommendedNutrients}*`,
    `N: ${round(perAcreNutrients.n)} kg`,
    `${formatNutrientLabel('p')}: ${round(perAcreNutrients.p)} kg`,
    `${formatNutrientLabel('k')}: ${round(perAcreNutrients.k)} kg`,
    separator,
    `*${labels.totalRequirement}*`,
    `N: ${round(totalNutrients.n)} kg`,
    `${formatNutrientLabel('p')}: ${round(totalNutrients.p)} kg`,
    `${formatNutrientLabel('k')}: ${round(totalNutrients.k)} kg`,
    separator,
    `*${labels.fertilizerReq}*`
  );

  if (fertilizerRows.length) {
    fertilizerRows.forEach((row) => {
      lines.push(`${row.grade.name}: ${round(row.kg)} kg (${round(row.bags)} bags)`);
    });
  } else {
    lines.push(labels.noFertilizer);
  }

  lines.push(
    separator,
    `*${labels.nutrientBalance}*`,
    `${labels.supplied} - N: ${round(supplied.n)} kg, ${formatNutrientLabel('p')}: ${round(supplied.p)} kg, ${formatNutrientLabel('k')}: ${round(supplied.k)} kg`,
    `${labels.balance} - N: ${round(balance.n)} kg, ${formatNutrientLabel('p')}: ${round(balance.p)} kg, ${formatNutrientLabel('k')}: ${round(balance.k)} kg`,
    `${labels.excess} - N: ${round(excess.n)} kg, ${formatNutrientLabel('p')}: ${round(excess.p)} kg, ${formatNutrientLabel('k')}: ${round(excess.k)} kg`
  );

  if (mode === 'crop' && splitPlan.length) {
    lines.push(separator, `*${labels.splitDosePlan}*`);
    splitPlan.forEach(({ dose, nutrients, calculation }, index) => {
      const rows = calculation.results.filter((row) => row.kg > 0.01);
      lines.push('', `*${index + 1}. ${dose.stage}*`);
      lines.push(`${labels.target} N: ${round(nutrients.n)} kg, ${formatNutrientLabel('p')}: ${round(nutrients.p)} kg, ${formatNutrientLabel('k')}: ${round(nutrients.k)} kg`);
      if (dose.notes) lines.push(`${labels.note}: ${dose.notes}`);
      if (dose.gypsum_kg) lines.push(`${labels.gypsum}: ${dose.gypsum_kg} kg`);
      if (dose.top_dressing_n_kg) lines.push(`${labels.topDressing}: ${dose.top_dressing_n_kg} kg N`);
      if (rows.length) {
        rows.forEach((row) => lines.push(`${row.grade.name}: ${round(row.kg)} kg (${round(row.bags)} bags)`));
      } else {
        lines.push(labels.noFertilizerSplit);
      }
    });
  }

  const notes = language === 'te' 
    ? AGRONOMIC_NOTES_TE.map((note) => repairTeluguText(note))
    : AGRONOMIC_NOTES_EN;
  
  lines.push(
    separator,
    `*${labels.importantNotes}*`,
    ...notes.map((note, index) => `${index + 1}. ${note}`),
    separator,
    `*${labels.generatedBy}*`,
    labels.officer,
    labels.mandal,
    separator,
    `${labels.tryIt} www.agronix.in`
  );

  return stripWhatsAppMarkdown(lines.filter((line, index, all) => line !== '' || all[index - 1] !== '').join('\n'));
}

function stripWhatsAppMarkdown(value: string) {
  const normalized = value
    .normalize('NFKC')
    .replace(/^#+\s*/gm, '');

  return normalized
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isWhatsAppSafeCharacter(character: string) {
  const code = character.codePointAt(0) || 0;
  return code === 9 || code === 10 || code === 13 || (code >= 32 && code <= 126) || (code >= 0x0c00 && code <= 0x0c7f);
}

function generatePdfFilename(farmerDetails?: FarmerDetails): string {
  let filename = '';
  
  // Priority 1: Farmer Name + Village
  if (farmerDetails?.farmerName && farmerDetails?.village) {
    filename = `${farmerDetails.farmerName}_${farmerDetails.village}`;
  }
  // Priority 2: Farmer Name only
  else if (farmerDetails?.farmerName) {
    filename = farmerDetails.farmerName;
  }
  // Priority 3: Village only
  else if (farmerDetails?.village) {
    filename = farmerDetails.village;
  }
  // Priority 4: Date fallback
  else {
    const date = new Date();
    filename = date.toISOString().split('T')[0];
  }
  
  // Add suffix
  filename += '_Fertilizer_Calculation';
  
  // Replace spaces with underscores
  filename = filename.replace(/\s+/g, '_');
  
  // Remove invalid characters: / \ : * ? " < > |
  filename = filename.replace(/[/\\:*?"<>|]/g, '');
  
  // Remove duplicate underscores
  filename = filename.replace(/_+/g, '_');
  
  // Trim leading/trailing underscores
  filename = filename.replace(/^_|_$/g, '');
  
  // Maximum filename length 80 characters
  if (filename.length > 80) {
    filename = filename.substring(0, 80);
    // Ensure we don't cut in the middle of a word
    const lastUnderscore = filename.lastIndexOf('_');
    if (lastUnderscore > 40) {
      filename = filename.substring(0, lastUnderscore);
    }
  }
  
  return `${filename}.pdf`;
}

function buildFertilizerReportHtml(input: FertilizerReportInput) {
  const {
    language,
    mode,
    area,
    required,
    results,
    supplied,
    balance,
    excess,
    selectedRecommendation,
    splitPlan,
    farmerDetails,
  } = input;

  const totalBags = results.reduce((sum, row) => sum + row.bags, 0);

  const labels = language === 'te' ? repairTeluguRecord({
    title: 'స్మార్ట్ ఎరువుల కాలిక్యులేటర్',
    subtitle: 'తిర్యాణి వ్యవసాయ పోర్టల్',
    universityRec: 'వ్యవసాయ విశ్వవిద్యాలయ సిఫారసు',
    cropDetails: 'పంట వివరాలు',
    details: 'గణన వివరాలు',
    crop: 'పంట',
    season: 'సీజన్',
    recommendation: 'సిఫారసు',
    selectedArea: 'ఎంచుకున్న విస్తీర్ణం',
    date: 'తేదీ',
    farmerDetails: 'రైతు వివరాలు',
    farmer: 'రైతు',
    village: 'గ్రామం',
    ppb: 'పీపీబీ',
    surveyNo: 'సర్వే నంబర్',
    mobile: 'మొబైల్',
    areaAcre: 'విస్తీర్ణం',
    acre: 'ఎకరాలు',
    nutrientBalance: 'పోషక సమతుల్యత',
    nutrient: 'పోషకం',
    required: 'అవసరం',
    supplied: 'అందించినది',
    balance: 'మిగులు / లోటు',
    excess: 'అదనపు',
    fertilizerReq: 'ఎరువుల అవసరం',
    fertilizer: 'ఎరువు',
    grade: 'గ్రేడ్ (N:P:K)',
    quantity: 'పరిమాణం (కి.గ్రా)',
    bags: 'బస్తాలు',
    totalBags: 'మొత్తం బస్తాలు',
    splitDosePlan: 'విడతల వారీ ఎరువుల మోతాదు',
    stage: 'దశ',
    fertilizers: 'ఎరువులు',
    none: 'లేదు',
    note: 'గమనిక',
    gypsum: 'జిప్సం',
    topDressing: 'టాప్ డ్రెస్సింగ్',
    basal: 'బేసల్ మోతాదు',
    das: 'రోజుల తరువాత',
    kg: 'కి.గ్రా',
    agronomicNotes: 'ముఖ్యమైన సాంకేతిక సూచనలు',
    generatedBy: 'తయారు చేసినది',
    officer: 'కె. వినయ్ రెడ్డి, ఎం.ఎస్సీ (అగ్రి)',
    mao: 'మండల వ్యవసాయ అధికారి',
    mandal: 'తిర్యాణి మండలం',
    district: 'కొమురం భీం ఆసిఫాబాద్ జిల్లా',
  }) : {
    title: 'SMART FERTILIZER CALCULATOR',
    subtitle: 'AGRONIX · Tiryani Agri Portal',
    universityRec: 'Agriculture University Recommendation',
    cropDetails: 'Crop Details',
    details: 'Calculation Details',
    crop: 'Crop',
    season: 'Season',
    recommendation: 'Recommendation',
    selectedArea: 'Selected Area',
    date: 'Date',
    farmerDetails: 'Farmer Details',
    farmer: 'Farmer',
    village: 'Village',
    ppb: 'PPB',
    surveyNo: 'Survey No',
    mobile: 'Mobile',
    areaAcre: 'Area',
    acre: 'Acres',
    nutrientBalance: 'NUTRIENT BALANCE',
    nutrient: 'Nutrient',
    required: 'Required',
    supplied: 'Supplied',
    balance: 'Balance',
    excess: 'Excess',
    fertilizerReq: 'FERTILIZER REQUIREMENTS',
    fertilizer: 'Fertilizer',
    grade: 'Grade (N:P:K)',
    quantity: 'Quantity (kg)',
    bags: 'Bags',
    totalBags: 'TOTAL BAGS',
    splitDosePlan: 'SPLIT DOSE PLAN',
    stage: 'Stage',
    fertilizers: 'Fertilizers',
    none: 'None',
    note: 'Note',
    gypsum: 'Gypsum',
    topDressing: 'Top dressing',
    basal: 'Basal Application',
    das: 'DAS',
    kg: 'kg',
    agronomicNotes: 'IMPORTANT AGRONOMIC NOTES',
    generatedBy: 'Generated By',
    officer: 'K. Vinay Reddy, M.Sc (Ag.)',
    mao: 'Mandal Agriculture Officer',
    mandal: 'Tiryani Mandal',
    district: 'Kumram Bheem Asifabad District',
  };

  const formatStageName = (stage: string) => {
    // Remove 15 Days stage as per requirements
    if (stage.includes('15 Days')) return null;
    if (language === 'te') {
      if (stage.includes('Basal')) return labels.basal;
      if (stage.includes('DAS')) return stage.replace('DAS', labels.das);
    }
    return stage;
  };

  const getBalanceColor = (value: number) => {
    if (Math.abs(value) < 0.1) return '#16a34a'; // Green - balanced
    if (value > 0) return '#eab308'; // Yellow - excess
    return '#dc2626'; // Red - deficient
  };

  const filteredSplitPlan = splitPlan.filter(({ dose }) => formatStageName(dose.stage) !== null);

  const agronomicNotes = language === 'te' ? AGRONOMIC_NOTES_TE.map(repairTeluguText) : AGRONOMIC_NOTES_EN;
  const reportDate = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

  // Build farmer details string for PDF
  const farmerDetailsParts: string[] = [];
  if (farmerDetails?.farmerName) farmerDetailsParts.push(`${labels.farmer}: ${farmerDetails.farmerName}`);
  if (farmerDetails?.village) farmerDetailsParts.push(`${labels.village}: ${farmerDetails.village}`);
  if (farmerDetails?.ppbNumber) farmerDetailsParts.push(`${labels.ppb}: ${farmerDetails.ppbNumber}`);
  if (farmerDetails?.surveyNumber) farmerDetailsParts.push(`${labels.surveyNo}: ${farmerDetails.surveyNumber}`);
  if (farmerDetails?.mobileNumber) farmerDetailsParts.push(`${labels.mobile}: ${farmerDetails.mobileNumber}`);
  if (farmerDetails?.acreage) farmerDetailsParts.push(`${labels.areaAcre}: ${farmerDetails.acreage} ${labels.acre}`);

  return `
    <div class="fertilizer-pdf ${language === 'te' ? 'telugu' : 'english'}">
      <header class="report-header">
        <div class="header-inner">
          <div class="header-text">
            <h1>${labels.title}</h1>
            <p>${labels.subtitle}</p>
          </div>
          <div class="header-date">${labels.date}: ${reportDate}</div>
        </div>
      </header>

      ${farmerDetailsParts.length > 0 ? `
        <section class="report-card farmer-card">
          <h2>${labels.farmerDetails}</h2>
          <div class="card-body">
            <div class="farmer-details-text">${farmerDetailsParts.join(' &nbsp;|&nbsp; ')}</div>
          </div>
        </section>
      ` : ''}

      <section class="report-card">
        <h2>${mode === 'crop' ? labels.cropDetails : labels.details}</h2>
        <div class="card-body">
          <table class="info-table">
            <tbody>
              ${mode === 'crop' ? `
                <tr>
                  <td class="info-label">${labels.universityRec}</td>
                  <td class="info-value">${recommendationLabel(selectedRecommendation)} - ${recommendationNpkLabel(selectedRecommendation)}</td>
                </tr>
                <tr>
                  <td class="info-label">${labels.crop}</td>
                  <td class="info-value">${selectedRecommendation.crop}</td>
                </tr>
                <tr>
                  <td class="info-label">${labels.season}</td>
                  <td class="info-value">${selectedRecommendation.season}</td>
                </tr>
                <tr>
                  <td class="info-label">${labels.selectedArea}</td>
                  <td class="info-value">${formatSelectedArea(area, language)}</td>
                </tr>
              ` : `
                <tr>
                  <td class="info-label">${labels.selectedArea}</td>
                  <td class="info-value">${formatSelectedArea(area, language)}</td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </section>

      <section class="report-card">
        <h2>${labels.nutrientBalance}</h2>
        <div class="card-body">
          <table class="data-table">
            <thead>
              <tr>
                <th>${labels.nutrient}</th>
                <th>${labels.required}</th>
                <th>${labels.supplied}</th>
                <th>${labels.balance}</th>
                <th>${labels.excess}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="row-label">N</td>
                <td>${round(required.n)} ${labels.kg}</td>
                <td>${round(supplied.n)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(balance.n)}">${round(balance.n)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(excess.n)}">${round(excess.n)} ${labels.kg}</td>
              </tr>
              <tr>
                <td class="row-label">P2O5</td>
                <td>${round(required.p)} ${labels.kg}</td>
                <td>${round(supplied.p)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(balance.p)}">${round(balance.p)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(excess.p)}">${round(excess.p)} ${labels.kg}</td>
              </tr>
              <tr>
                <td class="row-label">K2O</td>
                <td>${round(required.k)} ${labels.kg}</td>
                <td>${round(supplied.k)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(balance.k)}">${round(balance.k)} ${labels.kg}</td>
                <td class="balance-cell" style="color: ${getBalanceColor(excess.k)}">${round(excess.k)} ${labels.kg}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="report-card">
        <h2>${labels.fertilizerReq}</h2>
        <div class="card-body">
          <table class="data-table">
            <thead>
              <tr>
                <th>${labels.fertilizer}</th>
                <th>${labels.grade}</th>
                <th>${labels.quantity}</th>
                <th>${labels.bags}</th>
              </tr>
            </thead>
            <tbody>
              ${results.filter((row) => row.kg > 0.01).map((row) => `
                <tr>
                  <td class="row-label">${row.grade.name}</td>
                  <td>${row.grade.n}:${row.grade.p}:${row.grade.k}</td>
                  <td>${round(row.kg)}</td>
                  <td><strong>${round(row.bags)}</strong></td>
                </tr>
              `).join('')}
              <tr class="total-row">
                <td colspan="3"><strong>${labels.totalBags}</strong></td>
                <td><strong>${round(totalBags)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      ${mode === 'crop' && filteredSplitPlan.length > 0 ? `
        <section class="report-card">
          <h2>${labels.splitDosePlan}</h2>
          <div class="card-body">
            <table class="data-table">
              <thead>
                <tr>
                  <th>${labels.stage}</th>
                  <th>N (${labels.kg})</th>
                  <th>P2O5 (${labels.kg})</th>
                  <th>K2O (${labels.kg})</th>
                  <th>${labels.fertilizers}</th>
                </tr>
              </thead>
              <tbody>
                ${filteredSplitPlan.map(({ dose, nutrients, calculation }) => {
                  const stageName = formatStageName(dose.stage);
                  if (!stageName) return '';
                  const rows = formatFertilizerRows(calculation.results);
                  return `
                    <tr>
                      <td class="row-label"><strong>${stageName}</strong></td>
                      <td>${round(nutrients.n)}</td>
                      <td>${round(nutrients.p)}</td>
                      <td>${round(nutrients.k)}</td>
                      <td class="left-cell">${rows.length ? rows.join(', ') : labels.none}</td>
                    </tr>
                    ${dose.notes ? `
                      <tr>
                        <td colspan="5" class="note-row">${labels.note}: ${dose.notes}</td>
                      </tr>
                    ` : ''}
                    ${dose.gypsum_kg ? `
                      <tr>
                        <td colspan="5" class="note-row">${labels.gypsum}: ${dose.gypsum_kg} ${labels.kg}</td>
                      </tr>
                    ` : ''}
                    ${dose.top_dressing_n_kg ? `
                      <tr>
                        <td colspan="5" class="note-row">${labels.topDressing}: ${dose.top_dressing_n_kg} ${labels.kg} N</td>
                      </tr>
                    ` : ''}
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>
      ` : ''}

      ${agronomicNotes.length > 0 ? `
        <section class="report-card">
          <h2>${labels.agronomicNotes}</h2>
          <div class="card-body notes-list">
            ${agronomicNotes.map((note, index) => `<p><strong>${index + 1}.</strong> ${note}</p>`).join('')}
          </div>
        </section>
      ` : ''}

      <footer class="report-footer">
        <table class="footer-table">
          <tbody>
            <tr>
              <td class="footer-label">${labels.generatedBy}</td>
              <td class="footer-officer">${labels.officer}</td>
            </tr>
            <tr>
              <td class="footer-label">${labels.mao}</td>
              <td class="footer-location">${labels.mandal}, ${labels.district}</td>
            </tr>
            <tr>
              <td colspan="2" class="footer-portal">${labels.subtitle}</td>
            </tr>
          </tbody>
        </table>
      </footer>
    </div>
  `;
}

function createFertilizerReportElement(html: string) {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.background = '#ffffff';

  container.innerHTML = `
    <style>
      .fertilizer-pdf {
        box-sizing: border-box;
        width: 794px;
        padding: 16px;
        background: #ffffff;
        color: #0f172a;
        font-family: 'Inter', Arial, "Noto Sans Telugu", "Nirmala UI", "Gautami", sans-serif;
        line-height: 1.4;
      }
      .fertilizer-pdf .report-header {
        margin-bottom: 12px;
        padding: 12px 16px;
        border-radius: 10px;
        background: linear-gradient(120deg, #15803d 0%, #15803d 60%, #14532d 100%);
      }
      .fertilizer-pdf .header-inner {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .fertilizer-pdf h1 {
        margin: 0;
        font-size: 17px;
        font-weight: 900;
        text-transform: uppercase;
        letter-spacing: 0.6px;
        color: #ffffff;
      }
      .fertilizer-pdf .header-text p {
        margin: 3px 0 0;
        font-size: 11px;
        font-weight: 700;
        color: #a7f3d0;
      }
      .fertilizer-pdf .header-date {
        font-size: 10px;
        font-weight: 800;
        color: #ffffff;
        background: rgba(255, 255, 255, 0.16);
        border: 1px solid rgba(255, 255, 255, 0.3);
        padding: 5px 12px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .fertilizer-pdf .report-card {
        margin-bottom: 10px;
        border: 1px solid #000000;
        border-radius: 8px;
        overflow: hidden;
        background: #ffffff;
      }
      .fertilizer-pdf .report-card h2 {
        margin: 0;
        padding: 6px 12px;
        background: #ffffff;
        color: #14532d;
        font-size: 12px;
        font-weight: 800;
        letter-spacing: 0.3px;
        border-bottom: 1px solid #000000;
      }
      .fertilizer-pdf .card-body {
        padding: 8px 10px;
      }
      .fertilizer-pdf .farmer-card .card-body {
        padding: 7px 10px;
      }
      .fertilizer-pdf .farmer-details-text {
        font-size: 10.5px;
        font-weight: 600;
        color: #064e3b;
        line-height: 1.4;
      }
      .fertilizer-pdf .info-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      .fertilizer-pdf .info-table td {
        padding: 5px 9px;
        border: 1px solid #000000;
      }
      .fertilizer-pdf .info-label {
        font-weight: 800;
        color: #14532d;
        width: 42%;
        background: #ecfdf5;
      }
      .fertilizer-pdf .info-value {
        font-weight: 600;
        color: #1e293b;
      }
      .fertilizer-pdf .data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 11px;
      }
      .fertilizer-pdf .data-table th {
        background: #059669;
        color: #ffffff;
        font-weight: 800;
        font-size: 10.5px;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        padding: 6px 8px;
        border: 1px solid #000000;
        text-align: center;
      }
      .fertilizer-pdf .data-table td {
        padding: 5px 9px;
        border: 1px solid #000000;
        font-weight: 600;
        text-align: center;
        color: #1e293b;
      }
      .fertilizer-pdf .data-table tbody tr:nth-child(even) td {
        background: #f0fdf4;
      }
      .fertilizer-pdf .info-table tr:first-child td,
      .fertilizer-pdf .data-table thead th {
        border-top: none;
      }
      .fertilizer-pdf .info-table tr:last-child td,
      .fertilizer-pdf .data-table tbody tr:last-child td {
        border-bottom: none;
      }
      .fertilizer-pdf .info-table td:first-child,
      .fertilizer-pdf .data-table th:first-child,
      .fertilizer-pdf .data-table td:first-child {
        border-left: none;
      }
      .fertilizer-pdf .info-table td:last-child,
      .fertilizer-pdf .data-table th:last-child,
      .fertilizer-pdf .data-table td:last-child {
        border-right: none;
      }
      .fertilizer-pdf .row-label {
        font-weight: 800;
        color: #064e3b;
      }
      .fertilizer-pdf .balance-cell {
        font-weight: 800;
      }
      .fertilizer-pdf .left-cell {
        text-align: left;
      }
      .fertilizer-pdf .total-row td {
        background: #d1fae5 !important;
        font-weight: 900;
        color: #064e3b;
        border-top: 2px solid #000000;
      }
      .fertilizer-pdf .note-row {
        background: #fef9c3 !important;
        font-size: 10px;
        font-weight: 600;
        color: #854d0e;
        text-align: left;
      }
      .fertilizer-pdf .notes-list {
        font-size: 10.5px;
      }
      .fertilizer-pdf .notes-list p {
        margin: 0 0 5px;
        font-weight: 600;
        text-align: left;
        color: #1e293b;
      }
      .fertilizer-pdf .notes-list p:last-child {
        margin-bottom: 0;
      }
      .fertilizer-pdf .report-footer {
        margin-top: 10px;
        padding-top: 8px;
        border-top: 2px solid #059669;
      }
      .fertilizer-pdf .footer-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 10px;
      }
      .fertilizer-pdf .footer-table td {
        padding: 3px 8px;
        font-weight: 600;
      }
      .fertilizer-pdf .footer-label {
        font-weight: 900;
        color: #14532d;
        width: 32%;
      }
      .fertilizer-pdf .footer-officer {
        font-weight: 700;
        color: #1e293b;
      }
      .fertilizer-pdf .footer-location {
        font-weight: 600;
        color: #1e293b;
      }
      .fertilizer-pdf .footer-portal {
        font-weight: 800;
        color: #15803d;
        text-align: center;
        padding-top: 6px;
      }
      .fertilizer-pdf.telugu {
        font-family: "Noto Sans Telugu", "Nirmala UI", "Gautami", Arial, sans-serif;
      }
    </style>
    ${html}
  `;
  document.body.appendChild(container);
  return container;
}

function getInitialSelected(grades: FertilizerGrade[]) {
  const defaultNames = new Set(['SSP', 'Urea', 'MOP']);
  return grades.filter((grade) => defaultNames.has(grade.name)).map(gradeKey);
}

function recommendationMergeKey(recommendation: CropRecommendation) {
  return [
    recommendation.crop_name,
    recommendation.crop || '',
    recommendation.zone || '',
    recommendation.season || '',
    recommendation.variety || '',
  ].join('|').trim().toLowerCase();
}

function mergeRecommendationsWithDefaults(rows: CropRecommendation[]) {
  const activeRows = rows.filter((row) => row.is_active !== false);
  const inactiveKeys = new Set(rows.filter((row) => row.is_active === false).map(recommendationMergeKey));
  const merged = new Map<string, CropRecommendation>();

  DEFAULT_RECOMMENDATIONS.forEach((recommendation) => {
    const key = recommendationMergeKey(recommendation);
    if (!inactiveKeys.has(key)) merged.set(key, recommendation);
  });
  activeRows.forEach((recommendation) => merged.set(recommendationMergeKey(recommendation), recommendation));

  return [...merged.values()].sort((a, b) => a.crop_name.localeCompare(b.crop_name));
}

function supabaseErrorMessage(error: unknown) {
  if (!error) return 'Unknown Supabase error';
  if (typeof error === 'string') return error;
  if (typeof error === 'object') {
    const details = error as { message?: string; details?: string; hint?: string; code?: string };
    return [details.message, details.details, details.hint, details.code ? `Code: ${details.code}` : ''].filter(Boolean).join(' ');
  }
  return String(error);
}

function isMissingColumnError(error: unknown, column: string) {
  const message = supabaseErrorMessage(error).toLowerCase();
  return message.includes(column.toLowerCase()) || message.includes('schema cache') || message.includes('column');
}

function isMissingConflictTargetError(error: unknown) {
  const message = supabaseErrorMessage(error).toLowerCase();
  return message.includes('42p10') || message.includes('unique') || message.includes('constraint') || message.includes('conflict');
}

function mergeGradeIntoList(list: FertilizerGrade[], grade: FertilizerGrade) {
  if (!grade.name) return list;
  const byName = grade.name.trim().toLowerCase();
  const next = list.filter((item) => item.name.trim().toLowerCase() !== byName);
  next.push(grade);
  return next.sort((a, b) => a.name.localeCompare(b.name));
}

function mergeRecommendationIntoList(list: CropRecommendation[], recommendation: CropRecommendation) {
  const key = recommendationMergeKey(recommendation);
  const next = list.filter((item) => recommendationMergeKey(item) !== key);
  next.push(recommendation);
  return next.sort((a, b) => a.crop_name.localeCompare(b.crop_name));
}

async function loadCropRecommendations() {
  let response: any = await supabase
    .from('crop_fertilizer_recommendations')
    .select('id, crop_name, crop, zone, season, variety, n, p, k, nutrients, area_unit, split_plan, is_active')
    .order('crop_name');

  if (response.error) {
    response = await supabase
      .from('crop_fertilizer_recommendations')
      .select('id, crop_name, crop, zone, season, variety, n, p, k, area_unit, split_plan, is_active')
      .order('crop_name');
  }

  if (response.error) return DEFAULT_RECOMMENDATIONS;

  return mergeRecommendationsWithDefaults((response.data || []).map((row: any) => ({
    id: row.id,
    crop_name: row.crop_name,
    crop: row.crop || row.crop_name,
    zone: row.zone || 'All Zones',
    season: row.season || 'Vanakalam',
    variety: row.variety || 'Normal',
    n: numberValue(row.n),
    p: numberValue(row.p),
    k: numberValue(row.k),
    nutrients: typeof row.nutrients === 'object' && row.nutrients ? row.nutrients as Record<string, number> : undefined,
    area_unit: row.area_unit || 'acre',
    split_plan: Array.isArray(row.split_plan) ? row.split_plan as SplitDose[] : DEFAULT_SPLIT,
    is_active: row.is_active,
  })));
}

async function saveFertilizerGradeRecord(
  payload: Omit<FertilizerGrade, 'id'> & { composition: Record<string, number>; is_active: boolean },
  grade: FertilizerGrade
) {
  const serverId = grade.id && !grade.id.startsWith('local-') ? grade.id : null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { composition: _composition, ...legacyPayload } = payload;
  const writePayload = async (record: typeof payload | typeof legacyPayload) => {
    if (serverId) {
      return supabase.from('fertilizer_grades').update(record as never).eq('id', serverId);
    }

    const upsertResponse = await supabase.from('fertilizer_grades').upsert(record, { onConflict: 'name' });
    if (!upsertResponse.error || !isMissingConflictTargetError(upsertResponse.error)) return upsertResponse;

    const existing = await supabase
      .from('fertilizer_grades')
      .select('id')
      .eq('name', payload.name)
      .limit(1)
      .maybeSingle();
    if (existing.error) return existing;
    if (existing.data?.id) {
      return supabase.from('fertilizer_grades').update(record as never).eq('id', existing.data.id);
    }
    return supabase.from('fertilizer_grades').insert(record as never);
  };

  let response = await writePayload(payload);
  if (response.error && isMissingColumnError(response.error, 'composition')) {
    response = await writePayload(legacyPayload);
  }
  return response;
}

async function saveCropRecommendationRecord(
  payload: Omit<CropRecommendation, 'id'> & { nutrients: Record<string, number>; is_active: boolean },
  crop: CropRecommendation
) {
  const serverId = crop.id && !crop.id.startsWith('local-') ? crop.id : null;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { nutrients: _nutrients, ...legacyPayload } = payload;
  const writePayload = async (record: typeof payload | typeof legacyPayload) => {
    if (serverId) {
      return supabase.from('crop_fertilizer_recommendations').update(record as never).eq('id', serverId);
    }

    const upsertResponse = await supabase.from('crop_fertilizer_recommendations').upsert(record as never, { onConflict: 'crop_name' });
    if (!upsertResponse.error || !isMissingConflictTargetError(upsertResponse.error)) return upsertResponse;

    const existing = await supabase
      .from('crop_fertilizer_recommendations')
      .select('id')
      .eq('crop_name', payload.crop_name as string)
      .eq('crop', payload.crop as string)
      .eq('zone', payload.zone as string)
      .eq('season', payload.season as string)
      .eq('variety', payload.variety as string)
      .limit(1)
      .maybeSingle();
    if (existing.error) return existing;
    if (existing.data?.id) {
      return supabase.from('crop_fertilizer_recommendations').update(record as never).eq('id', existing.data.id);
    }
    return supabase.from('crop_fertilizer_recommendations').insert(record as never);
  };

  let response = await writePayload(payload);
  if (response.error && isMissingColumnError(response.error, 'nutrients')) {
    response = await writePayload(legacyPayload);
  }
  return response;
}

function uniqueValues(values: Array<string | undefined>) {
  return [...new Set(values.filter((value): value is string => Boolean(value)))];
}

function recommendationCrop(recommendation: CropRecommendation) {
  return recommendation.crop || recommendation.crop_name.split(' - ')[0];
}

function recommendationLabel(recommendation: CropRecommendation) {
  return [
    recommendation.crop || recommendation.crop_name,
    recommendation.season,
    recommendation.zone,
    recommendation.variety,
  ].filter(Boolean).join(' | ');
}

function recommendationValue(value: number) {
  return Number.isInteger(value) ? String(value) : String(round(value));
}

function recommendationNpkLabel(recommendation: CropRecommendation) {
  const crop = recommendationCrop(recommendation);
  const season = recommendation.season || '';
  const variety = recommendation.variety || '';

  if (crop === 'Paddy' && season === 'Vanakalam') {
    return recommendation.zone === 'Southern Telangana' ? '40-48:24:16' : '40-48:20:16';
  }
  if (crop === 'Paddy' && season === 'Yasangi') return '48-60:24:16';
  if (crop === 'Maize' && season === 'Vanakalam' && variety === 'Normal') return '72-80:24:20';
  if (crop === 'Maize' && season === 'Vanakalam' && variety === 'Sweet Corn') return '60-72:24:20';
  if (crop === 'Maize' && season === 'Yasangi' && variety === 'Normal') return '80-90:32:32';
  if (crop === 'Maize' && season === 'Yasangi' && variety === 'Sweet Corn') return '72-80:24:20';
  if (crop === 'Maize' && season === 'Yasangi' && variety === 'Baby Corn') return '60-70:24:20';

  return `${recommendationValue(recommendation.n)}:${recommendationValue(recommendation.p)}:${recommendationValue(recommendation.k)}`;
}

export function FertilizerCalculator({ embedded = false }: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const { isAdminUser, isTestUser, isOfficerUser, user } = useAuth();
  const toast = useToast();
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const showCompactHeader = !user || isAdminUser || isTestUser || isOfficerUser;
  const { language, toggleLanguage } = useLanguage();
  const uiLabels = useMemo(() => (language === 'te' ? repairTeluguRecord(UI_LABELS.te) : UI_LABELS.en), [language]);
  const visibleAgronomicNotes = useMemo(() => (language === 'te' ? AGRONOMIC_NOTES_TE.map(repairTeluguText) : AGRONOMIC_NOTES_EN), [language]);
  const [mode, setMode] = useState<'simple' | 'crop'>('crop');
  const [simpleTab, setSimpleTab] = useState<'forward' | 'reverse'>('forward');
  const [grades, setGrades] = useState<FertilizerGrade[]>(DEFAULT_GRADES);
  const [recommendations, setRecommendations] = useState<CropRecommendation[]>(DEFAULT_RECOMMENDATIONS);
  const [loadingData, setLoadingData] = useState(false);
  const [required, setRequired] = useState<Nutrients>({ n: 48, p: 24, k: 24 });
  const [selectedKeys, setSelectedKeys] = useState<string[]>(() => getInitialSelected(DEFAULT_GRADES));
  const [reverseBags, setReverseBags] = useState<Record<string, number>>({});
  const [selectedCrop, setSelectedCrop] = useState('Cotton');
  const [selectedZone, setSelectedZone] = useState('All Zones');
  const [selectedSeason, setSelectedSeason] = useState('Vanakalam');
  const [selectedVariety, setSelectedVariety] = useState('Hybrid');
  const [area, setArea] = useState({ value: 1, unit: 'acres' });
  const [gradeDraft, setGradeDraft] = useState<FertilizerGrade>({ name: '', n: 0, p: 0, k: 0, s: 0, bag_kg: 50 });
  const [cropDraft, setCropDraft] = useState<CropRecommendation>({ crop_name: '', n: 0, p: 0, k: 0, area_unit: 'acre', split_plan: DEFAULT_SPLIT });
  const [saveNotice, setSaveNotice] = useState<{ type: 'grade' | 'crop'; label: string; details: string } | null>(null);
  const [savedCalculations, setSavedCalculations] = useState<Array<{ id: string; input: unknown; output: unknown; created_at: string }>>([]);
  const [farmerDetails, setFarmerDetails] = useState<FarmerDetails>({
    farmerName: '',
    village: '',
    ppbNumber: '',
    surveyNumber: '',
    mobileNumber: '',
    acreage: '',
  });
  const [showFarmerDetails, setShowFarmerDetails] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [isResettingFarmer, setIsResettingFarmer] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fertilizerFilter, setFertilizerFilter] = useState<'all' | 'popular' | 'complex' | 'straight'>('all');

  const filteredGrades = useMemo(() => {
    if (fertilizerFilter === 'all') return grades;
    if (fertilizerFilter === 'popular') {
      const popularNames = ['urea', 'dap', 'mop', '20-20-0-13', '28-28-0'];
      return grades.filter((g) => popularNames.some((p) => g.name.toLowerCase().includes(p)));
    }
    if (fertilizerFilter === 'complex') {
      return grades.filter((g) => {
        const comp = gradeComposition(g);
        const count = (numberValue(comp.n) > 0 ? 1 : 0) + (numberValue(comp.p) > 0 ? 1 : 0) + (numberValue(comp.k) > 0 ? 1 : 0);
        return count >= 2;
      });
    }
    if (fertilizerFilter === 'straight') {
      return grades.filter((g) => {
        const comp = gradeComposition(g);
        const count = (numberValue(comp.n) > 0 ? 1 : 0) + (numberValue(comp.p) > 0 ? 1 : 0) + (numberValue(comp.k) > 0 ? 1 : 0);
        return count <= 1;
      });
    }
    return grades;
  }, [fertilizerFilter, grades]);

  // Two-way acreage sync
  useEffect(() => {
    if (farmerDetails.acreage && farmerDetails.acreage !== String(area.value)) {
      setFarmerDetails(prev => ({ ...prev, acreage: String(area.value) }));
    }
  }, [area.value]);

  const handleFarmerAcreageChange = (value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue > 0) {
      setArea(prev => ({ ...prev, value: numValue }));
    }
    setFarmerDetails(prev => ({ ...prev, acreage: value }));
  };

  const handleMobileNumberChange = (value: string) => {
    // Only validate if entered
    if (value === '') {
      setFarmerDetails(prev => ({ ...prev, mobileNumber: value }));
      return;
    }
    // Allow only digits, max 10 digits
    const digitsOnly = value.replace(/\D/g, '').slice(0, 10);
    setFarmerDetails(prev => ({ ...prev, mobileNumber: digitsOnly }));
  };

  useEffect(() => {
    const loadCalculatorData = async () => {
      setLoadingData(true);
      const [loadedGrades, loadedRecommendations] = await Promise.all([loadFertilizerGrades(), loadCropRecommendations()]);

      setGrades(loadedGrades);
      setSelectedKeys((current) => {
        const kept = current.filter((key) => loadedGrades.some((grade) => gradeKey(grade) === key));
        return kept.length ? kept : getInitialSelected(loadedGrades);
      });
      setRecommendations(loadedRecommendations);
      setLoadingData(false);
    };

    void loadCalculatorData();
  }, []);

  const refreshSavedCalculations = async () => {
    if (!isAdminUser) return;
    const { data, error } = await supabase
      .from('fertilizer_calculation_records')
      .select('id, input, output, created_at')
      .order('created_at', { ascending: false })
      .limit(5);
    if (!error) setSavedCalculations(data || []);
  };

  useEffect(() => {
    void refreshSavedCalculations();
  }, [isAdminUser]);

  const selectedGrades = useMemo(
    () => grades.filter((grade) => selectedKeys.includes(gradeKey(grade))),
    [grades, selectedKeys]
  );
  const calculation = useMemo(() => calculateFertilizers(required, selectedGrades), [required, selectedGrades]);
  const cropOptions = useMemo(() => uniqueValues(recommendations.map(recommendationCrop)), [recommendations]);
  const recommendationsForCrop = useMemo(
    () => recommendations.filter((recommendation) => recommendationCrop(recommendation) === selectedCrop),
    [recommendations, selectedCrop]
  );
  const zoneOptions = useMemo(() => uniqueValues(recommendationsForCrop.map((recommendation) => recommendation.zone)), [recommendationsForCrop]);
  const seasonOptions = useMemo(() => uniqueValues(recommendationsForCrop.map((recommendation) => recommendation.season)), [recommendationsForCrop]);
  const varietyOptions = useMemo(
    () => uniqueValues(
      recommendationsForCrop
        .filter((recommendation) => !selectedSeason || recommendation.season === selectedSeason)
        .map((recommendation) => recommendation.variety)
    ),
    [recommendationsForCrop, selectedSeason]
  );
  const adminCropOptions = useMemo(() => uniqueValues([...recommendations.map(recommendationCrop), 'Cotton', 'Paddy', 'Maize', 'Redgram', 'Greengram', 'Sesamum']), [recommendations]);
  const adminZoneOptions = useMemo(() => uniqueValues([...recommendations.map((recommendation) => recommendation.zone), 'All Zones', 'Northern Telangana', 'Central Telangana', 'Southern Telangana']), [recommendations]);
  const adminSeasonOptions = useMemo(() => uniqueValues([...recommendations.map((recommendation) => recommendation.season), 'Vanakalam', 'Yasangi', 'All Seasons']), [recommendations]);
  const adminVarietyOptions = useMemo(() => uniqueValues([...recommendations.map((recommendation) => recommendation.variety), 'Normal', 'Hybrid', 'Sweet Corn', 'Pop Corn', 'Baby Corn', 'Long Duration']), [recommendations]);
  const selectedRecommendation = useMemo(
    () =>
      recommendationsForCrop.find((recommendation) =>
        (recommendation.zone === selectedZone || recommendation.zone === 'All Zones' || selectedZone === 'All Zones') &&
        recommendation.season === selectedSeason &&
        recommendation.variety === selectedVariety
      ) ||
      recommendationsForCrop.find((recommendation) => recommendation.season === selectedSeason) ||
      recommendationsForCrop[0] ||
      recommendations[0],
    [recommendations, recommendationsForCrop, selectedSeason, selectedVariety, selectedZone]
  );
  const recommendationNutrients = useMemo(() => {
    const acres = Math.max(0, getAcres(area.value, area.unit));
    const base: Nutrients = {
      n: selectedRecommendation.n * acres,
      p: selectedRecommendation.p * acres,
      k: selectedRecommendation.k * acres,
    };
    // Filter out metadata fields that should not be treated as nutrients
    const metadataFields = new Set(['base_n', 'base_p', 'base_k', 'top_dressing_n_kg', 'gypsum_kg', 'gypsum_notes']);
    Object.entries(selectedRecommendation.nutrients || {}).forEach(([nutrient, value]) => {
      if (!metadataFields.has(nutrient)) {
        base[nutrient] = numberValue(value) * acres;
      }
    });
    return base;
  }, [area, selectedRecommendation]);
  const recommendationCalculation = useMemo(
    () => calculateFertilizers(recommendationNutrients, selectedGrades),
    [recommendationNutrients, selectedGrades]
  );
  const splitFertilizerPlan = useMemo(
    () => (selectedRecommendation.split_plan || DEFAULT_SPLIT).map((dose) => {
      const doseNutrients: Nutrients = {
        n: recommendationNutrients.n * dose.nPct / 100,
        p: recommendationNutrients.p * dose.pPct / 100,
        k: recommendationNutrients.k * dose.kPct / 100,
      };
      Object.entries(dose.nutrientsPct || {}).forEach(([nutrient, percent]) => {
        doseNutrients[nutrient] = numberValue(recommendationNutrients[nutrient]) * numberValue(percent) / 100;
      });
      return {
        dose,
        nutrients: doseNutrients,
        calculation: calculateFertilizers(doseNutrients, selectedGrades),
      };
    }),
    [recommendationNutrients, selectedGrades, selectedRecommendation.split_plan]
  );

  useEffect(() => {
    if (zoneOptions.length > 0 && !zoneOptions.includes(selectedZone)) {
      setSelectedZone(zoneOptions[0]);
    }
  }, [selectedZone, zoneOptions]);

  useEffect(() => {
    if (seasonOptions.length > 0 && !seasonOptions.includes(selectedSeason)) {
      setSelectedSeason(seasonOptions[0]);
    }
  }, [seasonOptions, selectedSeason]);

  useEffect(() => {
    if (varietyOptions.length > 0 && !varietyOptions.includes(selectedVariety)) {
      setSelectedVariety(varietyOptions[0]);
    }
  }, [selectedVariety, varietyOptions]);
  const reverseTotals = useMemo(
    () => grades.reduce((total, grade) => {
      const bags = reverseBags[gradeKey(grade)] || 0;
      const kg = bags * grade.bag_kg;
      return {
        n: total.n + kg * (grade.n / 100),
        p: total.p + kg * (grade.p / 100),
        k: total.k + kg * (grade.k / 100),
      };
    }, emptyNutrients()),
    [grades, reverseBags]
  );
  const activeRequired = mode === 'crop' ? recommendationNutrients : required;
  const activeCalculation = mode === 'crop' ? recommendationCalculation : calculation;

  const totalBags = useMemo(
    () => (activeCalculation?.results || []).reduce((sum, r) => sum + (r.bags || 0), 0),
    [activeCalculation?.results]
  );
  const totalKg = useMemo(
    () => (activeCalculation?.results || []).reduce((sum, r) => sum + (r.kg || 0), 0),
    [activeCalculation?.results]
  );
  const activeResults = useMemo(
    () => (activeCalculation?.results || []).filter((r) => r.kg > 0.01),
    [activeCalculation?.results]
  );

  const toggleGrade = (key: string) => {
    setSelectedKeys((current) => current.includes(key) ? current.filter((item) => item !== key) : [...current, key]);
  };

  const applyPreset = (preset: Nutrients) => {
    setRequired(preset);
    setMode('simple');
    setSimpleTab('forward');
  };

  const resetCalculator = async () => {
    setIsResetting(true);
    setMode('crop');
    setSimpleTab('forward');
    setRequired({ n: 48, p: 24, k: 24 });
    setSelectedKeys(getInitialSelected(grades));
    setReverseBags({});
    setSelectedCrop('Cotton');
    setSelectedZone('All Zones');
    setSelectedSeason('Vanakalam');
    setSelectedVariety('Hybrid');
    setArea({ value: 1, unit: 'acres' });
    setFarmerDetails({
      farmerName: '',
      village: '',
      ppbNumber: '',
      surveyNumber: '',
      mobileNumber: '',
      acreage: '',
    });
    setCopied(false);
    setFertilizerFilter('all');
    // Small delay to show spinning animation
    await new Promise(resolve => setTimeout(resolve, 350));
    setIsResetting(false);
  };

  const resetFarmerDetails = async () => {
    setIsResettingFarmer(true);
    setFarmerDetails({
      farmerName: '',
      village: '',
      ppbNumber: '',
      surveyNumber: '',
      mobileNumber: '',
      acreage: '',
    });
    // Small delay to show spinning animation
    await new Promise(resolve => setTimeout(resolve, 500));
    setIsResettingFarmer(false);
  };

  const saveGrade = async (grade: FertilizerGrade) => {
    const payload = {
      name: grade.name.trim(),
      n: numberValue(grade.n),
      p: numberValue(grade.p),
      k: numberValue(grade.k),
      s: numberValue(grade.s),
      bag_kg: numberValue(grade.bag_kg) || 50,
      composition: {
        n: numberValue(grade.n),
        p: numberValue(grade.p),
        k: numberValue(grade.k),
        s: numberValue(grade.s),
        ...(grade.composition || {}),
      },
      is_active: true,
    };
    if (!payload.name) return;
    const { error } = await saveFertilizerGradeRecord(payload, grade);
    if (error) {
      toast.showError('Save failed', `Could not save fertilizer grade: ${supabaseErrorMessage(error)}`);
      return;
    }
    const savedGrade: FertilizerGrade = {
      ...grade,
      ...payload,
      composition: payload.composition,
      is_active: true,
    };
    const refreshedGrades = await loadFertilizerGrades();
    const visibleGrades = mergeGradeIntoList(refreshedGrades, savedGrade);
    setGrades(visibleGrades);
    setSelectedKeys((current) => {
      const kept = current.filter((key) => visibleGrades.some((item) => gradeKey(item) === key));
      return kept.length ? kept : getInitialSelected(visibleGrades);
    });
    setSaveNotice({
      type: 'grade',
      label: payload.name,
      details: `Grade ${payload.n}:${payload.p}:${payload.k}${payload.s ? `:${payload.s}` : ''} | ${payload.bag_kg} kg bag`,
    });
    setGradeDraft({ name: '', n: 0, p: 0, k: 0, s: 0, bag_kg: 50 });
  };

  const deleteGrade = async (grade: FertilizerGrade) => {
    const gradeConfirmed = await askConfirm({
      title: `Delete fertilizer label "${grade.name}"?`,
      confirmLabel: 'Delete',
    });
    if (!gradeConfirmed) return;
    const key = gradeKey(grade);
    const serverId = grade.id && !grade.id.startsWith('local-') ? grade.id : null;

    if (serverId) {
      const deleteResponse = await supabase.from('fertilizer_grades').delete().eq('id', serverId);
      if (deleteResponse.error) {
        const inactiveResponse = await supabase.from('fertilizer_grades').update({ is_active: false }).eq('id', serverId);
        if (inactiveResponse.error) {
          toast.showError('Delete failed', 'Could not delete fertilizer label. Please check Supabase admin permissions.');
          return;
        }
      }
    }

    const refreshedGrades = await loadFertilizerGrades();
    setGrades(refreshedGrades.filter((item) => gradeKey(item) !== key));
    setSelectedKeys((current) => current.filter((item) => item !== key));
  };

  const saveCrop = async (crop: CropRecommendation) => {
    const payload = {
      crop_name: crop.crop_name.trim(),
      crop: crop.crop || crop.crop_name.trim(),
      zone: crop.zone || 'All Zones',
      season: crop.season || 'Vanakalam',
      variety: crop.variety || 'Normal',
      n: numberValue(crop.n),
      p: numberValue(crop.p),
      k: numberValue(crop.k),
      nutrients: {
        n: numberValue(crop.n),
        p: numberValue(crop.p),
        k: numberValue(crop.k),
        ...(crop.nutrients || {}),
      },
      area_unit: 'acre',
      split_plan: crop.split_plan || DEFAULT_SPLIT,
      is_active: true,
    };
    if (!payload.crop_name) return;
    const { error } = await saveCropRecommendationRecord(payload, crop);
    if (error) {
      toast.showError('Save failed', `Could not save crop recommendation: ${supabaseErrorMessage(error)}`);
      return;
    }
    const savedRecommendation: CropRecommendation = {
      ...crop,
      ...payload,
      nutrients: payload.nutrients,
      is_active: true,
    };
    const refreshedRecommendations = await loadCropRecommendations();
    setRecommendations(mergeRecommendationIntoList(refreshedRecommendations, savedRecommendation));
    setSaveNotice({
      type: 'crop',
      label: payload.crop_name,
      details: `${payload.crop} | ${payload.season} | ${payload.zone} | ${payload.variety} | N:P:K ${payload.n}:${payload.p}:${payload.k}`,
    });
    setCropDraft({ crop_name: '', crop: '', zone: 'All Zones', season: 'Vanakalam', variety: 'Normal', n: 0, p: 0, k: 0, area_unit: 'acre', split_plan: DEFAULT_SPLIT });
  };

  const deleteCrop = async (crop: CropRecommendation) => {
    const cropConfirmed = await askConfirm({
      title: `Delete crop recommendation "${crop.crop_name}"?`,
      confirmLabel: 'Delete',
    });
    if (!cropConfirmed) return;
    const serverId = crop.id && !crop.id.startsWith('local-') ? crop.id : null;

    if (serverId) {
      const deleteResponse = await supabase.from('crop_fertilizer_recommendations').delete().eq('id', serverId);
      if (deleteResponse.error) {
        const inactiveResponse = await supabase.from('crop_fertilizer_recommendations').update({ is_active: false }).eq('id', serverId);
        if (inactiveResponse.error) {
          toast.showError('Delete failed', 'Could not delete crop recommendation. Please check Supabase admin permissions.');
          return;
        }
      }
    }

    const refreshedRecommendations = await loadCropRecommendations();
    setRecommendations(refreshedRecommendations.filter((item) => (item.id || item.crop_name) !== (crop.id || crop.crop_name)));
  };

  const exportPdf = async () => {
    if (!activeCalculation || !activeCalculation.results || activeCalculation.results.length === 0) {
      toast.showWarning('Nothing to export', 'Please perform a calculation before exporting PDF.');
      return;
    }

    try {
      const { jsPDF } = await import('jspdf');
      const html2canvas = (await import('html2canvas')).default;

      const reportElement = createFertilizerReportElement(buildFertilizerReportHtml({
        language,
        mode,
        area,
        required: activeRequired,
        results: activeCalculation.results,
        supplied: activeCalculation.supplied,
        balance: activeCalculation.balance,
        excess: activeCalculation.excess,
        selectedRecommendation,
        recommendationNutrients,
        splitPlan: splitFertilizerPlan,
        farmerDetails,
      }));
      const canvas = await html2canvas(reportElement, {
        backgroundColor: '#ffffff',
        scale: 2,
        useCORS: true,
        logging: false,
      });
      reportElement.remove();

      const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
      applyDeterministicPdfMetadata(doc, `${farmerDetails.farmerName}|${farmerDetails.village}`);
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 18;
      const footerHeight = 24;
      const imageWidth = pageWidth - margin * 2;
      const pageImageHeight = pageHeight - margin * 2 - footerHeight;

      const naturalImageHeight = (canvas.height / canvas.width) * imageWidth;
      const fitScale = Math.min(1, pageImageHeight / naturalImageHeight);
      const fittedWidth = imageWidth * fitScale;
      const fittedHeight = naturalImageHeight * fitScale;
      const x = margin + (imageWidth - fittedWidth) / 2;

      doc.addImage(canvas.toDataURL('image/png'), 'PNG', x, margin, fittedWidth, fittedHeight);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(4, 120, 87);
      doc.text('AGRONIX | Generated by K. Vinay Reddy, MAO, Tiryani', pageWidth / 2, pageHeight - 16, { align: 'center' });
      doc.setFontSize(7);
      doc.setTextColor(71, 85, 105);
      doc.text('Page 1 of 1', pageWidth / 2, pageHeight - 7, { align: 'center' });
      const pdfFilename = generatePdfFilename(farmerDetails);
      doc.save(pdfFilename);
      await OfficerDocumentArchiveService.archiveGeneratedDocument(doc.output('blob'), {
        filename: pdfFilename,
        documentCategory: 'advisory',
        documentDate: new Date().toISOString().slice(0, 10),
        sourceModule: 'fertilizer_calculator',
        fileFormat: 'pdf',
        metadata: { farmerName: farmerDetails.farmerName, village: farmerDetails.village },
      });
    } catch (error) {
      console.error('PDF export error:', error);
      toast.showError('Export failed', 'Failed to export PDF. Please try again.');
    }
  };

  const shareWhatsApp = () => {
    try {
      // Check if we have valid calculation data
      if (!activeCalculation || !activeCalculation.results || activeCalculation.results.length === 0) {
        toast.showWarning('Nothing to share', 'Please perform a calculation before sharing on WhatsApp.');
        return;
      }
      
      const text = buildWhatsAppText({
        language,
        mode,
        area,
        required: activeRequired,
        results: activeCalculation.results,
        supplied: activeCalculation.supplied,
        balance: activeCalculation.balance,
        excess: activeCalculation.excess,
        selectedRecommendation: selectedRecommendation || { crop: 'Custom', n: 0, p: 0, k: 0, season: '', zone: '', variety: '' },
        recommendationNutrients: recommendationNutrients || activeRequired,
        splitPlan: splitFertilizerPlan || [],
        farmerDetails,
      });
      
      if (!text || text.trim().length === 0) {
        console.error('WhatsApp share: Generated text is empty');
        toast.showError('Share failed', 'Unable to generate WhatsApp message. Please try again.');
        return;
      }
      
      const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.error('WhatsApp share error:', error);
      toast.showError('Share failed', `Failed to share on WhatsApp: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  };

  const copyResult = async () => {
    try {
      if (!activeCalculation || !activeCalculation.results || activeCalculation.results.length === 0) {
        toast.showWarning('Nothing to copy', 'Please perform a calculation before copying the result.');
        return;
      }

      const text = buildWhatsAppText({
        language,
        mode,
        area,
        required: activeRequired,
        results: activeCalculation.results,
        supplied: activeCalculation.supplied,
        balance: activeCalculation.balance,
        excess: activeCalculation.excess,
        selectedRecommendation: selectedRecommendation || { crop: 'Custom', n: 0, p: 0, k: 0, season: '', zone: '', variety: '' },
        recommendationNutrients: recommendationNutrients || activeRequired,
        splitPlan: splitFertilizerPlan || [],
        farmerDetails,
      });

      if (!text || text.trim().length === 0) {
        toast.showError('Copy failed', 'Unable to generate result text. Please try again.');
        return;
      }

      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Copy result error:', error);
      toast.showError('Copy failed', 'Failed to copy result. Please try again.');
    }
  };

  const saveCalculation = async () => {
    const input = {
      mode,
      simpleTab,
      area,
      required: activeRequired,
      selectedRecommendation,
      selectedGrades,
    };
    const output = {
      supplied: activeCalculation.supplied,
      balance: activeCalculation.balance,
      excess: activeCalculation.excess,
      remarks: activeCalculation.remarks,
      results: activeCalculation.results.map((row) => ({
        fertilizer: row.grade.name,
        kg: row.kg,
        bags: row.bags,
        supplied: row.supplied,
      })),
    };
    const { error } = await supabase.from('fertilizer_calculation_records').insert({
      input,
      output,
      created_by: user?.id || null,
    } as never);
    if (error) {
      toast.showError('Save failed', 'Could not save calculation. Please apply the latest Supabase migration.');
      return;
    }
    setSaveNotice({
      type: 'crop',
      label: 'Saved successfully',
      details: `${mode === 'crop' ? recommendationLabel(selectedRecommendation) : 'Custom nutrients'} | ${formatNutrients(activeRequired)}`,
    });
    await refreshSavedCalculations();
  };

  return (
    <div className="space-y-4 print:space-y-2">
      {/* Header */}
      {!embedded && (
      <div className="mx-auto max-w-7xl px-4 pt-3 pb-1 sm:px-6 lg:px-8 print:hidden">
        {showCompactHeader ? (
          <ModulePageHeader
            className="mb-4"
            title={language === 'te' ? 'ఎరువుల కాలిక్యులేటర్' : 'Fertilizer Calculator'}
            subtitle={language === 'te' ? 'పంటకు అవసరమైన ఎరువుల లెక్కింపు' : 'Calculate crop fertilizer requirements'}
            icon={Package}
            onBack={!user ? () => navigate('/officer-toolkit/farm-calculators') : undefined}
            actions={!user ? <LanguageToggle language={language} onClick={toggleLanguage} accent="emerald" /> : undefined}
          />
        ) : (
          <section className="relative overflow-hidden rounded-xl border border-emerald-300/60 bg-gradient-to-br from-emerald-600 via-teal-700 to-emerald-800 p-3.5 sm:p-4 text-white shadow-md dark:border-emerald-700/60">
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-white/30 via-white/70 to-white/30" />
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3 sm:gap-3.5 min-w-0 flex-1">
              <BackButton onClick={() => navigate('/officer-toolkit/farm-calculators')} tone="solid" className="mt-1 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 shadow-sm ring-1 ring-white/25 backdrop-blur-xs text-white mt-0.5">
                    <FlaskConical className="h-5 w-5 sm:h-[22px] sm:w-[22px] text-white" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10px] sm:text-xs font-black uppercase tracking-wider text-emerald-100 mb-0.5">
                      {language === 'te' ? 'వ్యవసాయ కాలిక్యులేటర్లు' : 'Farm Calculators'}
                    </p>
                    <h1 className="text-base sm:text-lg md:text-xl font-black text-white leading-snug tracking-tight">
                      {language === 'te' ? 'ఎరువుల కాలిక్యులేటర్' : 'Fertilizer Calculator'}
                    </h1>
                    <p className="mt-0.5 text-xs sm:text-sm font-medium text-white/90 leading-snug max-w-3xl">
                      {language === 'te' ? 'పంటకు అవసరమైన ఎరువుల లెక్కింపు' : 'Calculate crop fertilizer requirements'}
                    </p>
                  </div>
                </div>
              </div>
              </div>
              <div className="flex shrink-0 items-center gap-2 self-start pt-1">
                <LanguageToggle language={language} onClick={toggleLanguage} tone="solid" />
              </div>
            </div>
          </section>
        )}


      </div>
      )}

      <div className="mx-auto max-w-7xl space-y-4 px-4 pb-6 sm:px-6 sm:pb-8 lg:px-8">
        {/* Step Guide Banner with Reset All */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 print:hidden">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 shadow-2xs dark:bg-emerald-950 dark:text-emerald-300">
                <Sparkles className="h-[18px] w-[18px]" />
              </span>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  {language === 'te' ? 'ఎరువుల లెక్కింపు మార్గదర్శి' : 'Fertilizer Calculation Guide'}
                </h2>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {language === 'te'
                    ? 'సిఫార్సు చేసిన మోతాదు లేదా మాన్యువల్ N-P-K ఆధారంగా ఎరువుల సంచులను లెక్కించండి.'
                    : 'Calculate required fertilizer bags based on crop recommendations or manual N-P-K.'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-start sm:self-auto w-fit">
              <button
                type="button"
                onClick={resetCalculator}
                disabled={isResetting}
                className="inline-flex w-fit items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-black text-slate-700 shadow-2xs transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <RotateCcw className={`h-3.5 w-3.5 text-slate-500 ${isResetting ? 'animate-spin' : ''}`} />
                {language === 'te' ? 'అన్నీ రీసెట్' : 'Reset All'}
              </button>
            </div>
          </div>

          <div className="mt-3.5 grid gap-2 sm:grid-cols-3 border-t border-slate-100 pt-3 dark:border-slate-800">
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/70 p-2.5 dark:bg-slate-800/40">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-black text-white shadow-2xs">1</span>
              <div>
                <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                  {language === 'te' ? 'పంట & విస్తీర్ణం' : '1. Crop & Land Area'}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {language === 'te' ? 'సిఫార్సును ఎంచుకోండి లేదా పోషకాలను నమోదు చేయండి.' : 'Select crop recommendation or enter custom N-P-K.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/70 p-2.5 dark:bg-slate-800/40">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-black text-white shadow-2xs">2</span>
              <div>
                <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                  {language === 'te' ? 'అందుబాటులో ఉన్న ఎరువులు' : '2. Available Fertilizers'}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {language === 'te' ? 'డీలర్ వద్ద ఉన్న ఎరువుల మూలాలను ఎంచుకోండి.' : 'Pick fertilizer sources available in dealer stock.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 rounded-xl bg-slate-50/70 p-2.5 dark:bg-slate-800/40">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-xs font-black text-white shadow-2xs">3</span>
              <div>
                <p className="text-xs font-black text-slate-800 dark:text-slate-200">
                  {language === 'te' ? 'సంచులు & విడతల షెడ్యూల్' : '3. Bags & Split Schedule'}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {language === 'te' ? 'సంచుల సంఖ్య మరియు విడత మోతాదులను చూడండి.' : 'Get total bag count and stage-wise split plan.'}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Farmer Details Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setShowFarmerDetails(!showFarmerDetails)}
              className="flex flex-1 items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm font-black text-slate-800 transition hover:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <span className="flex items-center gap-2.5">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 shadow-2xs dark:bg-emerald-950 dark:text-emerald-300">
                  <User className="h-4 w-4" />
                </span>
                <span>{uiLabels.farmerDetails}</span>
                <span className="rounded-full bg-slate-200/70 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                  {uiLabels.optional}
                </span>
              </span>
              {showFarmerDetails ? <ChevronUp className="h-4 w-4 text-slate-500" /> : <ChevronDown className="h-4 w-4 text-slate-500" />}
            </button>
            {showFarmerDetails && (
              <button
                type="button"
                onClick={resetFarmerDetails}
                disabled={isResettingFarmer}
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                aria-label={language === 'te' ? 'రైతు వివరాలను రీసెట్ చేయండి' : 'Reset Farmer Details'}
                title={language === 'te' ? 'రైతు వివరాలను రీసెట్ చేయండి' : 'Reset Farmer Details'}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isResettingFarmer ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
          {showFarmerDetails && (
            <div className="mt-3.5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <User className="h-3 w-3 text-slate-400" />
                  {uiLabels.farmerName}
                </span>
                <input
                  type="text"
                  value={farmerDetails.farmerName}
                  onChange={(e) => setFarmerDetails((prev) => ({ ...prev, farmerName: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder={uiLabels.optional}
                />
              </label>

              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <Phone className="h-3 w-3 text-slate-400" />
                  {uiLabels.mobileNumber}
                </span>
                <input
                  type="tel"
                  value={farmerDetails.mobileNumber}
                  onChange={(e) => handleMobileNumberChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder="10-digit mobile"
                />
              </label>

              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3 w-3 text-slate-400" />
                  {uiLabels.village}
                </span>
                <input
                  type="text"
                  value={farmerDetails.village}
                  onChange={(e) => setFarmerDetails((prev) => ({ ...prev, village: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder={uiLabels.optional}
                />
              </label>

              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <CreditCard className="h-3 w-3 text-slate-400" />
                  {uiLabels.ppbNumber}
                </span>
                <input
                  type="text"
                  value={farmerDetails.ppbNumber}
                  onChange={(e) => setFarmerDetails((prev) => ({ ...prev, ppbNumber: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder={uiLabels.optional}
                />
              </label>

              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <Hash className="h-3 w-3 text-slate-400" />
                  {uiLabels.surveyNumber}
                </span>
                <input
                  type="text"
                  value={farmerDetails.surveyNumber}
                  onChange={(e) => setFarmerDetails((prev) => ({ ...prev, surveyNumber: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder={uiLabels.optional}
                />
              </label>

              <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                <span className="flex items-center justify-between text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                  <span className="flex items-center gap-1.5">
                    <Maximize2 className="h-3 w-3 text-slate-400" />
                    {uiLabels.acreage}
                  </span>
                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold lowercase">
                    {uiLabels.syncsWithCalculator}
                  </span>
                </span>
                <input
                  type="number"
                  value={farmerDetails.acreage}
                  onChange={(e) => handleFarmerAcreageChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  placeholder="e.g. 2.5"
                />
              </label>
            </div>
          )}
        </section>

        {/* 2-Column Main Section: Calculation Inputs (Left) and Available Fertilizers (Right) */}
        <section className="grid gap-3 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            {/* Mode Switcher */}
            <div className="mb-3.5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('crop')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                  mode === 'crop'
                    ? 'bg-white text-emerald-800 shadow-sm dark:bg-slate-900 dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <Sprout className="h-4 w-4" />
                <span>{language === 'te' ? repairTeluguText(uiLabels.mode2Crop) : 'Crop Recommendation'}</span>
                {mode === 'crop' && (
                  <span className="hidden sm:inline-block rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                    Recommended
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setMode('simple')}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-black transition ${
                  mode === 'simple'
                    ? 'bg-white text-emerald-800 shadow-sm dark:bg-slate-900 dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{language === 'te' ? repairTeluguText(uiLabels.mode1Simple) : 'Manual Nutrients'}</span>
              </button>
            </div>

            {mode === 'crop' ? (
              <div className="space-y-3">
                {/* Primary Crop Selector */}
                <div>
                  <label className="block rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 shadow-2xs transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="flex items-center gap-1.5 text-[11px] font-black uppercase text-slate-500 dark:text-slate-400">
                      <Wheat className="h-3.5 w-3.5 text-emerald-600" />
                      {uiLabels.crop}
                    </span>
                    <select
                      value={selectedCrop}
                      onChange={(event) => setSelectedCrop(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-black text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {cropOptions.map((crop) => (
                        <option key={crop} value={crop}>{crop}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {/* Zone, Season, Variety */}
                <div className="grid grid-cols-3 gap-2">
                  <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{uiLabels.zone}</span>
                    <select
                      value={selectedZone}
                      onChange={(event) => setSelectedZone(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {zoneOptions.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
                    </select>
                  </label>
                  <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{uiLabels.season}</span>
                    <select
                      value={selectedSeason}
                      onChange={(event) => setSelectedSeason(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {seasonOptions.map((season) => <option key={season} value={season}>{season}</option>)}
                    </select>
                  </label>
                  <label className="block rounded-xl border border-slate-200 bg-slate-50/50 p-2 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
                    <span className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400">{uiLabels.variety}</span>
                    <select
                      value={selectedVariety}
                      onChange={(event) => setSelectedVariety(event.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-900 outline-none transition dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      {varietyOptions.map((variety) => <option key={variety} value={variety}>{variety}</option>)}
                    </select>
                  </label>
                </div>

                {/* Area & Unit Connected Input */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
                  <span className="block text-[11px] font-black uppercase text-slate-500 dark:text-slate-400 mb-1">
                    {uiLabels.area} & {uiLabels.unit}
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      value={area.value}
                      onChange={(event) => setArea((current) => ({ ...current, value: numberValue(event.target.value) }))}
                      className="w-2/3 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-black text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                    <select
                      value={area.unit}
                      onChange={(event) => setArea((current) => ({ ...current, unit: event.target.value }))}
                      className="w-1/3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none transition focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    >
                      <option value="acres">{uiLabels.acres}</option>
                      <option value="hectares">{uiLabels.hectares}</option>
                      <option value="guntas">{uiLabels.guntas}</option>
                    </select>
                  </div>
                </div>

                {/* University Recommendation Advisory Card */}
                <div className="rounded-xl border border-emerald-300/80 bg-gradient-to-br from-emerald-50/90 via-teal-50/50 to-emerald-50/90 p-3.5 text-emerald-950 shadow-2xs dark:border-emerald-800/80 dark:from-emerald-950/40 dark:via-teal-950/20 dark:to-emerald-950/40 dark:text-emerald-100">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-2xs">
                        <Sprout className="h-3.5 w-3.5" />
                      </span>
                      <span className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                        {uiLabels.cropDoseTitle || 'PJTSAU Recommended Dose'}
                      </span>
                    </div>
                    <span className="rounded-full bg-emerald-200/70 px-2 py-0.5 text-[11px] font-black text-emerald-900 dark:bg-emerald-900/60 dark:text-emerald-200">
                      {recommendationLabel(selectedRecommendation)}
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300">{uiLabels.perAcreShort || 'Per Acre'}:</span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-black text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200">
                      N: {selectedRecommendation?.n ?? 0} kg
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-2 py-0.5 text-xs font-black text-sky-800 dark:bg-sky-900 dark:text-sky-200">
                      P₂O₅: {selectedRecommendation?.p ?? 0} kg
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-2 py-0.5 text-xs font-black text-amber-800 dark:bg-amber-900 dark:text-amber-200">
                      K₂O: {selectedRecommendation?.k ?? 0} kg
                    </span>
                  </div>

                  <div className="mt-2.5 rounded-lg border border-emerald-200 bg-white/80 p-2 text-xs font-bold text-slate-800 dark:border-emerald-800/60 dark:bg-slate-900/80 dark:text-slate-200">
                    <span className="text-emerald-700 dark:text-emerald-400 font-black">{uiLabels.totalFieldRequirement || 'Total for'} {formatSelectedArea(area, language)}:</span>{' '}
                    <span className="font-black text-slate-900 dark:text-white">{formatNutrients(recommendationNutrients)}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 rounded-xl bg-emerald-50/70 p-1 text-xs font-black dark:bg-emerald-950/40">
                  <button
                    type="button"
                    onClick={() => setSimpleTab('forward')}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition sm:py-2 ${simpleTab === 'forward' ? 'bg-white text-emerald-800 shadow-sm dark:bg-slate-900 dark:text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'}`}
                  >
                    {simpleTab === 'forward' && <Check className="h-3.5 w-3.5" />}
                    {uiLabels.requiredToFertilizer}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimpleTab('reverse')}
                    className={`flex items-center justify-center gap-1 rounded-lg py-1.5 transition sm:py-2 ${simpleTab === 'reverse' ? 'bg-white text-emerald-800 shadow-sm dark:bg-slate-900 dark:text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'}`}
                  >
                    {simpleTab === 'reverse' && <Check className="h-3.5 w-3.5" />}
                    {uiLabels.bagsToNutrients}
                  </button>
                </div>

                {simpleTab === 'forward' ? (
                  <>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {(['n', 'p', 'k'] as const).map((key) => {
                        const colors = {
                          n: 'border-emerald-200 bg-emerald-50/40 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/30',
                          p: 'border-sky-200 bg-sky-50/40 text-sky-900 dark:border-sky-900 dark:bg-sky-950/30',
                          k: 'border-amber-200 bg-amber-50/40 text-amber-900 dark:border-amber-900 dark:bg-amber-950/30',
                        }[key];
                        return (
                          <label key={key} className={`block rounded-xl border p-2.5 shadow-2xs transition sm:p-3 ${colors}`}>
                            <span className="text-[11px] font-black uppercase text-slate-600 dark:text-slate-300">
                              {key === 'n' ? uiLabels.nitrogen : key === 'p' ? uiLabels.phosphorus : uiLabels.potash}
                            </span>
                            <div className="relative mt-1">
                              <input
                                type="number"
                                value={required[key]}
                                onChange={(event) => setRequired((current) => ({ ...current, [key]: numberValue(event.target.value) }))}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 pr-8 text-base font-black text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white sm:text-lg"
                              />
                              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-black text-slate-400">
                                kg
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    <div>
                      <span className="mb-1.5 block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {uiLabels.quickPresets || 'Quick N-P-K Presets'}:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {PRESETS.map((preset) => {
                          const isCurrent = required.n === preset.n && required.p === preset.p && required.k === preset.k;
                          return (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => applyPreset(preset)}
                              className={`rounded-lg border px-2.5 py-1 text-xs font-black transition ${
                                isCurrent
                                  ? 'border-emerald-600 bg-emerald-600 text-white shadow-xs'
                                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-emerald-950/40'
                              }`}
                            >
                              {preset.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {grades.map((grade) => (
                      <label key={gradeKey(grade)} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
                        <span className="min-w-0">
                          <span className="block text-xs font-black text-slate-900 dark:text-white">{grade.name}</span>
                          <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{grade.bag_kg} {uiLabels.kgBag}</span>
                        </span>
                        <input
                          type="number"
                          min="0"
                          value={reverseBags[gradeKey(grade)] || ''}
                          onChange={(event) => setReverseBags((current) => ({ ...current, [gradeKey(grade)]: numberValue(event.target.value) }))}
                          placeholder={uiLabels.bags}
                          className="w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right text-sm font-black text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Available Fertilizers */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-100 text-teal-700 shadow-2xs dark:bg-teal-950 dark:text-teal-300">
                  <Leaf className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">{uiLabels.availableFertilizers}</h2>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Select sources to fulfill requirements</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedKeys(getInitialSelected(grades))}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black text-slate-600 shadow-2xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                <RefreshCw className="h-3 w-3" /> {uiLabels.default}
              </button>
            </div>

            {/* Quick Filter Tabs */}
            <div className="mb-3 flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['all', 'popular', 'complex', 'straight'] as const).map((filter) => (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setFertilizerFilter(filter)}
                  className={`flex-1 rounded-md py-1 text-center text-[11px] font-black capitalize transition ${
                    fertilizerFilter === filter
                      ? 'bg-white text-emerald-800 shadow-2xs dark:bg-slate-900 dark:text-emerald-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {filter === 'all'
                    ? `${uiLabels.allSources || 'All'} (${grades.length})`
                    : filter === 'popular'
                    ? (uiLabels.popularCombos || 'Popular')
                    : filter === 'complex'
                    ? (uiLabels.complexGrades || 'Complex')
                    : (uiLabels.straightGrades || 'Straight')}
                </button>
              ))}
            </div>

            <div className="grid max-h-[19rem] gap-2 overflow-y-auto pr-1 sm:max-h-[22rem] sm:grid-cols-2">
              {filteredGrades.map((grade) => {
                const isSelected = selectedKeys.includes(gradeKey(grade));
                const composition = gradeComposition(grade);
                const nVal = numberValue(composition.n);
                const pVal = numberValue(composition.p);
                const kVal = numberValue(composition.k);
                const sVal = numberValue(composition.s);

                return (
                  <button
                    key={gradeKey(grade)}
                    type="button"
                    onClick={() => toggleGrade(gradeKey(grade))}
                    className={`relative flex flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/80 text-emerald-950 shadow-2xs ring-2 ring-emerald-500/20 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-100'
                        : 'border-slate-200 bg-slate-50/60 text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <span className="text-xs font-black leading-tight text-slate-900 dark:text-white">{grade.name}</span>
                      <span className="shrink-0 rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                        {grade.bag_kg} kg
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1 text-[10px] font-black">
                      {nVal > 0 && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">N {nVal}%</span>}
                      {pVal > 0 && <span className="rounded bg-sky-100 px-1.5 py-0.5 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200">P {pVal}%</span>}
                      {kVal > 0 && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">K {kVal}%</span>}
                      {sVal > 0 && <span className="rounded bg-purple-100 px-1.5 py-0.5 text-purple-800 dark:bg-purple-900/60 dark:text-purple-200">S {sVal}%</span>}
                    </div>

                    {isSelected && (
                      <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white shadow-2xs">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Live Gauges (Left) and Fertilizer Quantity Breakdown (Right) */}
        <section className="grid gap-3 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-100 text-sky-700 shadow-2xs dark:bg-sky-950 dark:text-sky-300">
                <FileText className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  {simpleTab === 'reverse' && mode === 'simple' ? uiLabels.reverseCalculation : uiLabels.liveCalculation}
                </h2>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Nutrient supply status</p>
              </div>
            </div>

            {simpleTab === 'reverse' && mode === 'simple' ? (
              <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                <NutrientGauge label={uiLabels.nitrogenSupplied} supplied={reverseTotals.n} target={reverseTotals.n} nutrientKey="n" color="emerald" />
                <NutrientGauge label={uiLabels.phosphorusSupplied} supplied={reverseTotals.p} target={reverseTotals.p} nutrientKey="p" color="sky" />
                <NutrientGauge label={uiLabels.potashSupplied} supplied={reverseTotals.k} target={reverseTotals.k} nutrientKey="k" color="amber" />
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                <NutrientGauge label={uiLabels.nSupplied} supplied={activeCalculation.supplied.n} target={activeRequired.n} nutrientKey="n" color="emerald" />
                <NutrientGauge label={uiLabels.pSupplied} supplied={activeCalculation.supplied.p} target={activeRequired.p} nutrientKey="p" color="sky" />
                <NutrientGauge label={uiLabels.kSupplied} supplied={activeCalculation.supplied.k} target={activeRequired.k} nutrientKey="k" color="amber" />
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700 shadow-2xs dark:bg-emerald-950 dark:text-emerald-300">
                <Package className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">{uiLabels.fertilizerQuantityBreakdown}</h2>
                <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total bags & nutrients supplied</p>
              </div>
            </div>

            {/* Headline Summary Card */}
            {activeResults.length > 0 ? (
              <div className="mb-3.5 rounded-xl border border-emerald-300/80 bg-gradient-to-br from-emerald-50 via-teal-50/50 to-emerald-50 p-3.5 text-emerald-950 shadow-2xs dark:border-emerald-800/80 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-emerald-950/40 dark:text-emerald-100">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-2xs">
                      <Package className="h-6 w-6" />
                    </span>
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                        {language === 'te' ? 'మొత్తం ఎరువుల అవసరం' : 'Total Fertilizer Requirement'}
                      </p>
                      <div className="flex items-baseline gap-2">
                        <span className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                          {round(totalBags)} <span className="text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400">{uiLabels.bags}</span>
                        </span>
                        <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                          ({round(totalKg)} {uiLabels.kg})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
                    {activeResults.map((r) => (
                      <span
                        key={gradeKey(r.grade)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200/80 bg-white/90 px-2 py-1 text-xs font-black text-slate-800 shadow-2xs dark:border-emerald-800/60 dark:bg-slate-900/90 dark:text-slate-200"
                      >
                        <span className="text-emerald-700 dark:text-emerald-400">{round(r.bags)}</span>
                        <span>{r.grade.name}</span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="overflow-hidden rounded-xl border border-slate-200 shadow-2xs dark:border-slate-800">
              <div className="table-scroll overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="bg-slate-900 text-white dark:bg-slate-950">
                    <tr>
                      <th className="px-3.5 py-2.5 font-black">{uiLabels.fertilizer}</th>
                      <th className="px-3 py-2.5 text-right font-black">{uiLabels.kg}</th>
                      <th className="px-3 py-2.5 text-right font-black">{uiLabels.bags}</th>
                      <th className="px-3 py-2.5 text-right font-black text-emerald-300">N (kg)</th>
                      <th className="px-3 py-2.5 text-right font-black text-sky-300">P₂O₅ (kg)</th>
                      <th className="px-3 py-2.5 text-right font-black text-amber-300">K₂O (kg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                    {activeCalculation.results.map((row) => (
                      <tr key={gradeKey(row.grade)} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 font-bold transition">
                        <td className="px-3.5 py-2.5 font-black text-slate-900 dark:text-white flex items-center gap-2">
                          <Package className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span>{row.grade.name}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300 font-bold">{round(row.kg)}</td>
                        <td className="px-3 py-2.5 text-right">
                          <span className="inline-block rounded-md bg-emerald-100 px-2 py-0.5 font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                            {round(row.bags)} {uiLabels.bags}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-700 dark:text-slate-200">{round(row.supplied.n)}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-700 dark:text-slate-200">{round(row.supplied.p)}</td>
                        <td className="px-3 py-2.5 text-right font-bold text-slate-700 dark:text-slate-200">{round(row.supplied.k)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-3">
              <SummaryTile title={uiLabels.balance} values={activeCalculation.balance} tone="bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-900" />
              <SummaryTile title={uiLabels.excess} values={activeCalculation.excess} tone="bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900" />
              <SummaryTile title={uiLabels.supplied} values={activeCalculation.supplied} tone="bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900" />
            </div>

            {activeCalculation.remarks.length > 0 && (
              <div className="mt-2.5 rounded-xl border border-amber-200 bg-amber-50/80 p-2.5 text-xs font-bold text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  {activeCalculation.remarks.map((remark) => <p key={remark}>{remark}</p>)}
                </div>
              </div>
            )}

            {/* Quick Action Buttons */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800 print:hidden">
              <button
                type="button"
                onClick={copyResult}
                disabled={!activeCalculation?.results?.length}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-3 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-slate-800 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-300 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-white dark:disabled:bg-slate-700"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                {copied ? (language === 'te' ? 'కాపీ అయింది' : 'Copied') : (language === 'te' ? 'ఫలితం కాపీ' : 'Copy Result')}
              </button>

              <button
                type="button"
                onClick={shareWhatsApp}
                disabled={!activeCalculation?.results?.length}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-emerald-700 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
                title="Share on WhatsApp"
              >
                <WhatsAppIcon className="h-4 w-4" />
                <span className="hidden sm:inline">WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={exportPdf}
                disabled={!activeCalculation?.results?.length}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-black text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                title="Export PDF"
              >
                <FileText className="h-4 w-4 text-rose-500" />
                <span className="hidden sm:inline">PDF</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={!activeCalculation?.results?.length}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-black text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                title="Print Report"
              >
                <Printer className="h-4 w-4" />
                <span className="hidden sm:inline">Print</span>
              </button>
            </div>
          </div>
        </section>

        {/* Smart Split Dose Planner */}
        {mode === 'crop' && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3.5 flex items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-100 text-teal-700 shadow-2xs dark:bg-teal-950 dark:text-teal-300">
                  <Calendar className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">{uiLabels.smartSplitDosePlanner}</h2>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Application timings and stage-wise split</p>
                </div>
              </div>
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-black text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {splitFertilizerPlan.length} {language === 'te' ? 'విడతలు' : 'Splits'}
              </span>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {splitFertilizerPlan.map(({ dose, nutrients, calculation: doseCalculation }, idx) => {
                const stageColors = [
                  'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20',
                  'border-sky-200 bg-sky-50/40 dark:border-sky-900/50 dark:bg-sky-950/20',
                  'border-indigo-200 bg-indigo-50/40 dark:border-indigo-900/50 dark:bg-indigo-950/20',
                  'border-amber-200 bg-amber-50/40 dark:border-amber-900/50 dark:bg-amber-950/20',
                ][idx % 4];

                const badgeColors = [
                  'bg-emerald-600 text-white',
                  'bg-sky-600 text-white',
                  'bg-indigo-600 text-white',
                  'bg-amber-600 text-white',
                ][idx % 4];

                const activeDoseResults = doseCalculation.results.filter((row) => row.kg > 0.01);

                return (
                  <div key={dose.stage} className={`flex flex-col justify-between rounded-xl border p-3.5 shadow-2xs transition ${stageColors}`}>
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-black ${badgeColors}`}>
                          {idx + 1}
                        </span>
                        <p className="text-xs font-black text-slate-900 dark:text-white leading-tight">{dose.stage}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-2">
                        <span className="rounded bg-white/80 dark:bg-slate-900/80 px-1.5 py-0.5 border border-slate-200/60 dark:border-slate-700/60">
                          Target: N {round(nutrients.n)} | P {round(nutrients.p)} | K {round(nutrients.k)} kg
                        </span>
                      </div>

                      {dose.notes && (
                        <div className="mb-2 flex items-start gap-1 rounded-lg bg-amber-100/70 p-1.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          <Info className="h-3 w-3 shrink-0 mt-0.5 text-amber-700" />
                          <span>{dose.notes}</span>
                        </div>
                      )}

                      {dose.top_dressing_n_kg && (
                        <p className="mb-1.5 text-[10px] font-bold text-sky-800 dark:text-sky-300 flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
                          Top dressing: {dose.top_dressing_n_kg} kg N
                        </p>
                      )}

                      {dose.gypsum_kg && (
                        <p className="mb-1.5 text-[10px] font-bold text-purple-800 dark:text-purple-300 flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-purple-500" />
                          Gypsum: {dose.gypsum_kg} kg
                        </p>
                      )}
                    </div>

                    <div className="mt-3 space-y-1.5 border-t border-slate-200/60 pt-2.5 dark:border-slate-800">
                      {activeDoseResults.length > 0 ? (
                        activeDoseResults.map((row) => (
                          <div
                            key={gradeKey(row.grade)}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-black shadow-2xs dark:border-slate-700 dark:bg-slate-900"
                          >
                            <span className="truncate text-slate-800 dark:text-slate-200">{row.grade.name}</span>
                            <span className="shrink-0 font-black text-emerald-700 dark:text-emerald-400">
                              {round(row.bags)} {uiLabels.bags} <span className="text-[10px] font-semibold text-slate-500">({round(row.kg)} kg)</span>
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="rounded-lg bg-white/70 px-2.5 py-1.5 text-center text-xs font-bold text-slate-400 dark:bg-slate-900/60 dark:text-slate-500">
                          {uiLabels.noFertilizerRequired}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Agronomic Notes */}
        <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-amber-950 shadow-sm dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          <h2 className="mb-2.5 flex items-center gap-2 text-sm font-black">
            <Leaf className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            {uiLabels.importantAgronomicNote}
          </h2>
          <ul className="grid gap-2 sm:grid-cols-2 text-xs font-bold">
            {visibleAgronomicNotes.map((note) => (
              <li key={note} className="flex items-start gap-2 rounded-lg bg-white/70 p-2 dark:bg-slate-900/50">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-600 dark:bg-amber-400" />
                <span>{note}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* Admin Panel */}
        {isAdminUser && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <h2 className="mb-3 text-base font-black text-slate-900 dark:text-white">{uiLabels.adminPanel}</h2>
            {saveNotice && (
              <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-emerald-950 shadow-2xs dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
                <p className="text-xs font-black">{uiLabels.savedSuccessfully}</p>
                <p className="mt-0.5 text-xs font-bold">{saveNotice.label}</p>
                <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">{saveNotice.details}</p>
              </div>
            )}
            <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black text-slate-900 dark:text-white">{uiLabels.saveCurrentCalculation}</p>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">{uiLabels.storesCompleteInput}</p>
                </div>
                <button type="button" onClick={saveCalculation} className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-emerald-500">
                  <Save className="h-3.5 w-3.5" /> {uiLabels.saveCalculation}
                </button>
              </div>
              {savedCalculations.length > 0 && (
                <div className="mt-2.5 grid gap-1.5">
                  {savedCalculations.map((entry) => (
                    <div key={entry.id} className="rounded-lg border border-slate-200 bg-white p-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
                      {uiLabels.saved} {new Date(entry.created_at).toLocaleString()}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="grid gap-3 lg:grid-cols-2">
              <AdminGradeEditor grades={grades} draft={gradeDraft} onDraftChange={setGradeDraft} onSave={saveGrade} onDelete={deleteGrade} loading={loadingData} />
              <AdminCropEditor
                crops={recommendations}
                draft={cropDraft}
                onDraftChange={setCropDraft}
                onSave={saveCrop}
                onDelete={deleteCrop}
                options={{ crops: adminCropOptions, zones: adminZoneOptions, seasons: adminSeasonOptions, varieties: adminVarietyOptions }}
              />
            </div>
          </section>
        )}
      </div>
      {confirmDialog}
      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}

function NutrientGauge({
  label,
  supplied,
  target,
  color,
  nutrientKey,
}: {
  label: string;
  supplied: number;
  target: number;
  color: 'emerald' | 'sky' | 'amber';
  nutrientKey: string;
}) {
  const diff = supplied - target;
  const isFulfilled = Math.abs(diff) < 0.2;
  const isDeficit = diff < -0.2;
  const percentage = target > 0 ? Math.min(150, Math.round((supplied / target) * 100)) : 100;
  const width = Math.min(100, Math.max(0, target > 0 ? (supplied / target) * 100 : 100));

  const barColors = {
    emerald: 'bg-emerald-500',
    sky: 'bg-sky-500',
    amber: 'bg-amber-500',
  }[color];

  const lightBgs = {
    emerald: 'bg-emerald-50/70 border-emerald-200/80 dark:bg-emerald-950/30 dark:border-emerald-900/50',
    sky: 'bg-sky-50/70 border-sky-200/80 dark:bg-sky-950/30 dark:border-sky-900/50',
    amber: 'bg-amber-50/70 border-amber-200/80 dark:bg-amber-950/30 dark:border-amber-900/50',
  }[color];

  return (
    <div className={`rounded-xl border p-3 shadow-2xs transition ${lightBgs}`}>
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2">
          <span className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-black ${
            color === 'emerald' ? 'bg-emerald-600 text-white' : color === 'sky' ? 'bg-sky-600 text-white' : 'bg-amber-600 text-white'
          }`}>
            {nutrientKey.toUpperCase()}
          </span>
          <span className="text-xs font-black text-slate-800 dark:text-slate-200">{label}</span>
        </div>
        <div>
          {isFulfilled ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-black text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
              <CheckCircle2 className="h-3 w-3" /> 100%
            </span>
          ) : isDeficit ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-black text-rose-800 dark:bg-rose-950 dark:text-rose-300">
              <AlertCircle className="h-3 w-3" /> -{round(Math.abs(diff))} kg
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-black text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              +{round(diff)} kg
            </span>
          )}
        </div>
      </div>

      <div className="flex items-baseline justify-between text-xs font-bold mb-1.5">
        <span className="text-slate-600 dark:text-slate-400">
          Supplied: <strong className="text-slate-900 dark:text-white font-black">{round(supplied)} kg</strong>
        </span>
        <span className="text-slate-500 dark:text-slate-400 text-[11px]">
          Target: {round(target)} kg ({percentage}%)
        </span>
      </div>

      <div className="h-2.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
        <div className={`h-full rounded-full transition-all duration-300 ${barColors}`} style={{ width: `${width}%` }} />
      </div>
    </div>
  );
}

function SummaryTile({ title, values, tone }: { title: string; values: Nutrients; tone: string }) {
  const isZero = numberValue(values.n) <= 0.05 && numberValue(values.p) <= 0.05 && numberValue(values.k) <= 0.05;
  const isBalance = title.toLowerCase().includes('balance') || title.toLowerCase().includes('సమతుల్యత');
  const isExcess = title.toLowerCase().includes('excess') || title.toLowerCase().includes('అధికం');

  let statusBadge = '';
  if (isBalance && isZero) {
    statusBadge = 'Optimal / 0 Deficit';
  } else if (isExcess && isZero) {
    statusBadge = 'No Excess';
  }

  return (
    <div className={`rounded-xl border p-3 shadow-2xs transition ${tone}`}>
      <div className="flex items-center justify-between gap-1 mb-1">
        <p className="text-[11px] font-black uppercase tracking-wider">{title}</p>
        {statusBadge && (
          <span className="rounded-full bg-white/80 dark:bg-slate-900/80 px-1.5 py-0.5 text-[9px] font-black">
            {statusBadge}
          </span>
        )}
      </div>
      <p className="mt-1 text-xs font-black">
        {visibleNutrientKeys(values)
          .filter((nutrient) => numberValue(values[nutrient]) > 0 || ['n', 'p', 'k'].includes(nutrient))
          .map((nutrient) => `${nutrient === 'p' ? 'P₂O₅' : nutrient === 'k' ? 'K₂O' : nutrient.toUpperCase()} ${round(numberValue(values[nutrient]))}`)
          .join(' | ')}
      </p>
    </div>
  );
}

function AdminGradeEditor({
  grades,
  draft,
  onDraftChange,
  onSave,
  onDelete,
  loading,
}: {
  grades: FertilizerGrade[];
  draft: FertilizerGrade;
  onDraftChange: (grade: FertilizerGrade) => void;
  onSave: (grade: FertilizerGrade) => void;
  onDelete: (grade: FertilizerGrade) => void;
  loading: boolean;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
      <h3 className="mb-2 text-xs font-black text-slate-900 dark:text-white">Fertilizer Grades</h3>
      <div className="grid gap-2">
        <EditorInputs value={draft} onChange={onDraftChange} />
        <button type="button" onClick={() => onSave(draft)} disabled={loading} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-emerald-500 disabled:opacity-50">
          <Plus className="h-3.5 w-3.5" /> Add Fertilizer
        </button>
      </div>
      <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
        {grades.map((grade) => (
          <EditableGradeRow key={gradeKey(grade)} grade={grade} onSave={onSave} onDelete={onDelete} />
        ))}
      </div>
    </div>
  );
}

function EditableGradeRow({ grade, onSave, onDelete }: { grade: FertilizerGrade; onSave: (grade: FertilizerGrade) => void; onDelete: (grade: FertilizerGrade) => void }) {
  const [value, setValue] = useState(grade);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      <EditorInputs value={value} onChange={setValue} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onSave(value)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-black text-white dark:bg-slate-800">
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button type="button" onClick={() => onDelete(grade)} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-black text-white hover:bg-rose-700">
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>
    </div>
  );
}

function EditorInputs({ value, onChange }: { value: FertilizerGrade; onChange: (grade: FertilizerGrade) => void }) {
  return (
    <div className="grid grid-cols-6 gap-1.5">
      <input value={value.name} onChange={(event) => onChange({ ...value, name: event.target.value })} placeholder="Name" className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      {(['n', 'p', 'k', 's'] as const).map((key) => (
        <input key={key} type="number" value={value[key]} onChange={(event) => onChange({ ...value, [key]: numberValue(event.target.value) })} placeholder={key.toUpperCase()} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      ))}
      <input type="number" value={value.bag_kg} onChange={(event) => onChange({ ...value, bag_kg: numberValue(event.target.value) })} placeholder="Bag" className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      <input
        defaultValue={compositionToText(value.composition)}
        onChange={(event) => onChange({ ...value, composition: parseCompositionText(event.target.value) })}
        placeholder="Extra nutrients Zn:1, B:0.5"
        className="col-span-6 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white"
      />
    </div>
  );
}

function AdminCropEditor({
  crops,
  draft,
  onDraftChange,
  onSave,
  onDelete,
  options,
}: {
  crops: CropRecommendation[];
  draft: CropRecommendation;
  onDraftChange: (crop: CropRecommendation) => void;
  onSave: (crop: CropRecommendation) => void;
  onDelete: (crop: CropRecommendation) => void;
  options: CropInputOptions;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 shadow-2xs dark:border-slate-800 dark:bg-slate-950/40">
      <h3 className="mb-2 text-xs font-black text-slate-900 dark:text-white">Crop Recommendations</h3>
      <CropInputs value={draft} onChange={onDraftChange} options={options} />
      <button type="button" onClick={() => onSave(draft)} className="mt-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-emerald-500">
        <Plus className="h-3.5 w-3.5" /> Add Crop
      </button>
      <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
        {crops.map((crop) => (
          <EditableCropRow key={crop.id || crop.crop_name} crop={crop} onSave={onSave} onDelete={onDelete} options={options} />
        ))}
      </div>
    </div>
  );
}

function EditableCropRow({ crop, onSave, onDelete, options }: { crop: CropRecommendation; onSave: (crop: CropRecommendation) => void; onDelete: (crop: CropRecommendation) => void; options: CropInputOptions }) {
  const [value, setValue] = useState(crop);
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-2 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
      <CropInputs value={value} onChange={setValue} options={options} />
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={() => onSave(value)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-black text-white dark:bg-slate-800">
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button type="button" onClick={() => onDelete(crop)} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-black text-white hover:bg-rose-700">
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>
    </div>
  );
}

type CropInputOptions = {
  crops: string[];
  zones: string[];
  seasons: string[];
  varieties: string[];
};

function CropInputs({ value, onChange, options }: { value: CropRecommendation; onChange: (crop: CropRecommendation) => void; options: CropInputOptions }) {
  return (
    <div className="grid grid-cols-6 gap-1.5">
      <input value={value.crop_name} onChange={(event) => onChange({ ...value, crop_name: event.target.value })} placeholder="Title" className="col-span-2 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      <AdminSelect value={value.crop || ''} options={options.crops} placeholder="Crop" onChange={(crop) => onChange({ ...value, crop })} />
      <AdminSelect value={value.zone || ''} options={options.zones} placeholder="Zone" onChange={(zone) => onChange({ ...value, zone })} />
      <AdminSelect value={value.season || ''} options={options.seasons} placeholder="Season" onChange={(season) => onChange({ ...value, season })} />
      <AdminSelect value={value.variety || ''} options={options.varieties} placeholder="Variety" onChange={(variety) => onChange({ ...value, variety })} />
      {(['n', 'p', 'k'] as const).map((key) => (
        <input key={key} type="number" value={value[key]} onChange={(event) => onChange({ ...value, [key]: numberValue(event.target.value) })} placeholder={key.toUpperCase()} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
      ))}
    </div>
  );
}

function AdminSelect({ value, options, placeholder, onChange }: { value: string; options: string[]; placeholder: string; onChange: (value: string) => void }) {
  const selectOptions = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <select value={value} onChange={(event) => onChange(event.target.value)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-slate-700 dark:bg-slate-900 dark:text-white">
      <option value="">{placeholder}</option>
      {selectOptions.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  );
}

export default FertilizerCalculator;


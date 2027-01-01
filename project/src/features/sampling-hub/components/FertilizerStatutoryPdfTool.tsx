import { localTodayDate } from '../../../shared/utils/dateUtils';
// DEVELOPMENT ONLY
// This module is hidden in production.
// Enable by running the app locally (npm run dev).

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, FlaskConical, RotateCcw, Save, FileText, ChevronDown, ChevronUp, HelpCircle, UserCheck, Store, ClipboardList, Mail } from 'lucide-react';
import {
  FertilizerPdfValues,
  FertilizerStatutoryFormType,
  generateAllFertilizerStatutoryPdf,
  generateFertilizerStatutoryPdf,
  getAllFertilizerPdfFileName,
  getFertilizerPdfFileName,
  initialFertilizerPdfValues,
  resolveFertilizerTypeGrade,
} from '../lib/statutoryFertilizerPdf';
import { FertilizerInstructionModal } from './FertilizerInstructionModal';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../../officers-toolkit/hooks/useOfficerJurisdictionAutofill';
import { getPincodeForMandal } from '../../../shared/data/telanganaMandalPincodes';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { ActionButton as SharedActionButton } from '../../../shared/components/ui/DesignSystem';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { FilePreviewModal } from '../../../shared/components/ui/FilePreviewModal';
import { CoveringLetterModal } from  './CoveringLetterModal';
import {
  QUALIFICATION_OPTIONS,
  TELANGANA_DISTRICTS,
  getMandalsForDistrict,
  getDivisionsForDistrict,
} from '../../../shared/data/telanganaDistrictMandalData';
import { withOthersOption, effectiveLocationValue, isAssistantDirectorOfAgriculture, isAssistantDirectorOfAgricultureT, ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT, statutoryDesignationDisplay, getAssistantDirectorLocationError } from '../../../shared/data/assistantDirectorLocation';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { useAuth } from '../../../shared/context/AuthContext';
import { getDefaultCoveringLetterFinancialYear } from '../hooks/useCoveringLetterMetadata';
import { resolveFinancialYearFromDate } from '../lib/sampleDateValidation';
const showCoveringLetter = true;
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import { findQueuedSampleCodeMatches, normalizeDealerKey, upsertCoveringLetterSample } from '../services/coveringLetterQueue';
import { validateAllModuleFields } from '../lib/statutoryRequiredFields';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { useSampleTargets } from '../../../shared/hooks/useSampleTargets';
import { SampleTargetSelect } from './SampleTargetSelect';
import { WholesalerSearchInput } from './WholesalerSearchInput';
import type { Dealer } from '../../../shared/types/database';

type FieldConfig = {
  key: keyof FertilizerPdfValues;
  label: string;
  type?: 'text' | 'date' | 'textarea' | 'select' | 'composition-checkboxes' | 'micro-nutrient-checkboxes' | 'water-soluble-checkboxes';
  options?: { label: string; value: string }[];
  placeholder?: string;
  displayFlag?: string;
  dynamicLabel?: boolean;
  readOnly?: boolean;
  useDivisionOptions?: boolean;
  condition?: (values: FertilizerPdfValues) => boolean;
};

type SectionConfig = {
  title: string;
  isCollapsible?: boolean;
  subtitle?: string;
  fields: FieldConfig[];
};

const STORAGE_KEY = 'tiryani-fertilizer-forms-draft';
const DRAFTS_KEY = 'tiryani-fertilizer-forms-named-drafts';

function getDefaultQuantity(values: FertilizerPdfValues): string {
  if (values.fertilizerCategory === 'Macro Nutrient Fertilizers') {
    return '400';
  } else if (values.fertilizerCategory === 'Micro Nutrient Fertilizers') {
    // Check if it's a chelated micro nutrient
    const chelatedTypes = [
      'Chelated Iron as Fe-EDTA (Fe 12%)',
      'Chelated Zinc as Zn-EDTA (Zn 12%)',
      'Mn EDTA (Mn 13%)',
    ];
    if (chelatedTypes.includes(values.microNutrientTypeGrade) || values.microNutrientTypeGrade?.includes('EDTA')) {
      return '50'; // Chelated micro nutrients 50g
    }
    return '100'; // Non-chelated micro nutrients 100g
  } else if (values.fertilizerCategory === 'Water Soluble Fertilizers') {
    return '100';
  }
  return values.stockPosition.trim() || ''; // Fallback to stock position if category doesn't match
}

/** Drafts intentionally exclude the independently-persisted covering-letter fields. */
type FertilizerDraftValues = Omit<
  FertilizerPdfValues,
  'financialYear' | 'letterNumber' | 'letterDate' | 'authorityType' | 'memoNumber' | 'memoDate' | 'division' | 'customDivision' | 'officerPhone'
>;

type SavedFertilizerDraft = {
  name: string;
  values: FertilizerDraftValues;
  updatedAt: string;
};

const physicalConditionOptions = [
  { label: 'Granular', value: 'Granular' },
  { label: 'Free flowing', value: 'Free flowing' },
  { label: 'Powder', value: 'Powder' },
  { label: 'Crystals', value: 'Crystals' },
  { label: 'Prilled', value: 'Prilled' },
];

const bagSourceOptions = [
  { label: 'Open bags', value: 'Open bags' },
  { label: 'Stitched bags', value: 'Stitched bags' },
  { label: 'Bulk', value: 'Bulk' },
];

const designationOptions = [
  { label: 'Mandal Agriculture Officer', value: 'Mandal Agriculture Officer' },
  { label: 'Asst. Director of Agriculture (R)', value: 'Asst. Director of Agriculture' },
  { label: 'Asst. Director of Agriculture (T)', value: 'Asst. Director of Agriculture (T)' },
  { label: 'Fertilizer Inspector', value: 'Fertilizer Inspector' },
];

export const fertilizerTypeGradeOptions = [
  { label: 'Ammonium Chloride (25% N)', value: 'Ammonium Chloride (25% N)' },
  { label: 'Ammonium Nitrate Phosphate (23-23-0)', value: 'Ammonium Nitrate Phosphate (23-23-0)' },
  { label: 'Ammonium Phosphate (14-28-0)', value: 'Ammonium Phosphate (14-28-0)' },
  { label: 'Ammonium Phosphate Sulphate (16-20-0-13)', value: 'Ammonium Phosphate Sulphate (16-20-0-13)' },
  { label: 'Ammonium Phosphate Sulphate (18-9-0)', value: 'Ammonium Phosphate Sulphate (18-9-0)' },
  { label: 'Ammonium Phosphate Sulphate (20-20-0-13)', value: 'Ammonium Phosphate Sulphate (20-20-0-13)' },
  { label: 'Ammonium Phosphate Sulphate Nitrate (20-20-0)', value: 'Ammonium Phosphate Sulphate Nitrate (20-20-0)' },
  { label: 'Ammonium Sulphate (20.5:00:00:23)', value: 'Ammonium Sulphate (20.5:00:00:23)' },
  { label: 'Ammonium Sulphate (20.5% N, 23% S)', value: 'Ammonium Sulphate (20.5% N, 23% S)' },
  { label: 'Ammonium Sulphate (20.6% N, 23% S)', value: 'Ammonium Sulphate (20.6% N, 23% S)' },
  { label: 'Calcium Ammonium Nitrate (25% N)', value: 'Calcium Ammonium Nitrate (25% N)' },
  { label: 'Calcium Ammonium Nitrate (26% N)', value: 'Calcium Ammonium Nitrate (26% N)' },
  { label: 'Diammonium Phosphate (16:44:0)', value: 'Diammonium Phosphate (16:44:0)' },
  { label: 'Diammonium Phosphate (18-46-0)', value: 'Diammonium Phosphate (18-46-0)' },
  { label: 'Mono Ammonium Phosphate (11-52-0)', value: 'Mono Ammonium Phosphate (11-52-0)' },
  { label: 'Mono Potassium Phosphate (0-52-34)', value: 'Mono Potassium Phosphate (0-52-34)' },
  { label: 'Muriate of Potash (60% K)', value: 'Muriate of Potash (60% K)' },
  { label: 'N.P.K (22-22-11)', value: 'N.P.K (22-22-11)' },
  { label: 'N.P.K. (10-26-26)', value: 'N.P.K. (10-26-26)' },
  { label: 'N.P.K. (12-32-16)', value: 'N.P.K. (12-32-16)' },
  { label: 'N.P.K. (14-28-14)', value: 'N.P.K. (14-28-14)' },
  { label: 'N.P.K. (14-35-14)', value: 'N.P.K. (14-35-14)' },
  { label: 'N.P.K. (15:15:15)', value: 'N.P.K. (15:15:15)' },
  { label: 'N.P.K. (16:16:16)', value: 'N.P.K. (16:16:16)' },
  { label: 'N.P.K. (17-17-17)', value: 'N.P.K. (17-17-17)' },
  { label: 'N.P.K. (19-19-19)', value: 'N.P.K. (19-19-19)' },
  { label: 'N.P.K.(20-10-10)', value: 'N.P.K.(20-10-10)' },
  { label: 'N.P.K. (28-28-0)', value: 'N.P.K. (28-28-0)' },
  { label: 'N.P.K. (28-28-28)', value: 'N.P.K. (28-28-28)' },
  { label: 'Nitro Phosphate (20-20-0)', value: 'Nitro Phosphate (20-20-0)' },
  { label: 'Nitrophosphate (24-24-0)', value: 'Nitrophosphate (24-24-0)' },
  { label: 'Nitrophosphate with Potash (15-15-15)', value: 'Nitrophosphate with Potash (15-15-15)' },
  { label: 'Potassium Sulphate (50% K)', value: 'Potassium Sulphate (50% K)' },
  { label: 'Single Superphosphate (16% P2O5)', value: 'Single Superphosphate (16% P2O5)' },
  { label: 'Triple Superphosphate (46% P2O5)', value: 'Triple Superphosphate (46% P2O5)' },
  { label: 'Urea (46% N)', value: 'Urea (46% N)' },
  { label: 'Urea Ammonium Nitrate (32%N)', value: 'Urea Ammonium Nitrate (32%N)' },
  { label: 'Urea Ammonium Phosphate (20-20-0)', value: 'Urea Ammonium Phosphate (20-20-0)' },
  { label: 'Urea Ammonium Phosphate (24-24-0)', value: 'Urea Ammonium Phosphate (24-24-0)' },
  { label: 'Urea Ammonium Phosphate (28-28-0)', value: 'Urea Ammonium Phosphate (28-28-0)' },
  { label: 'Urea Neemcoated (46% N)', value: 'Urea Neemcoated (46% N)' },
  { label: 'Other', value: 'Other' },
];

export const microNutrientTypeGradeOptions = [
  { label: 'Ammonium Molybdate (Mo 52%)', value: 'Ammonium Molybdate (Mo 52%)' },
  { label: 'Borax (Sodium Tetraborate) (B 10.5%)', value: 'Borax (Sodium Tetraborate) (B 10.5%)' },
  { label: 'Boric Acid (B 17%)', value: 'Boric Acid (B 17%)' },
  { label: 'Chelated Iron as Fe-EDTA (Fe 12%)', value: 'Chelated Iron as Fe-EDTA (Fe 12%)' },
  { label: 'Chelated Zinc as Zn-EDTA (Zn 12%)', value: 'Chelated Zinc as Zn-EDTA (Zn 12%)' },
  { label: 'Copper Sulphate (Cu 24%, S 12%)', value: 'Copper Sulphate (Cu 24%, S 12%)' },
  { label: 'Copper Sulphate Monohydrate (Cu 36%)', value: 'Copper Sulphate Monohydrate (Cu 36%)' },
  { label: 'Di-Sodium Octa Borate Tetrahydrate (B 20%)', value: 'Di-Sodium Octa Borate Tetrahydrate (B 20%)' },
  { label: 'Di-Sodium Tetra Borate Pentahydrate (B 14.5%)', value: 'Di-Sodium Tetra Borate Pentahydrate (B 14.5%)' },
  { label: 'Di-Sodium Tetra Borate Pentahydrate (B 15%)', value: 'Di-Sodium Tetra Borate Pentahydrate (B 15%)' },
  { label: 'Ferrous Sulphate (Fe 19%, S 10.5%)', value: 'Ferrous Sulphate (Fe 19%, S 10.5%)' },
  { label: 'Magnesium Sulphate (Mg 9.5%, S 12%)', value: 'Magnesium Sulphate (Mg 9.5%, S 12%)' },
  { label: 'Manganese Sulphate (Mn 30.5%, S 17%)', value: 'Manganese Sulphate (Mn 30.5%, S 17%)' },
  { label: 'Mn EDTA (Mn 13%)', value: 'Mn EDTA (Mn 13%)' },
  { label: 'Zinc Sulphate Heptahydrate (Zn 21%, S 10%)', value: 'Zinc Sulphate Heptahydrate (Zn 21%, S 10%)' },
  { label: 'Zinc Sulphate Monohydrate (Zn 33%, S 15%)', value: 'Zinc Sulphate Monohydrate (Zn 33%, S 15%)' },
  { label: 'Other', value: 'Other' },
];

const microNutrientCompositionMap: Record<string, { Zn?: string; Cu?: string; S?: string; Mn?: string; Mg?: string; B?: string; Fe?: string; Mo?: string; Zn_EDTA?: string; Fe_EDTA?: string; Mn_EDTA?: string; Cd?: string }> = {
  'Ammonium Molybdate (Mo 52%)': { Mo: '52%' },
  'Borax (Sodium Tetraborate) (B 10.5%)': { B: '10.5%' },
  'Boric Acid (B 17%)': { B: '17%' },
  'Chelated Iron as Fe-EDTA (Fe 12%)': { Fe_EDTA: '12%' },
  'Chelated Zinc as Zn-EDTA (Zn 12%)': { Zn_EDTA: '12%' },
  'Copper Sulphate (Cu 24%, S 12%)': { Cu: '24%', S: '12%' },
  'Copper Sulphate Monohydrate (Cu 36%)': { Cu: '36%' },
  'Di-Sodium Octa Borate Tetrahydrate (B 20%)': { B: '20%' },
  'Di-Sodium Tetra Borate Pentahydrate (B 14.5%)': { B: '14.5%' },
  'Di-Sodium Tetra Borate Pentahydrate (B 15%)': { B: '15%' },
  'Ferrous Sulphate (Fe 19%, S 10.5%)': { Fe: '19%', S: '10.5%' },
  'Magnesium Sulphate (Mg 9.5%, S 12%)': { Mg: '9.5%', S: '12%' },
  'Manganese Sulphate (Mn 30.5%, S 17%)': { Mn: '30.5%', S: '17%' },
  'Mn EDTA (Mn 13%)': { Mn_EDTA: '13%' },
  'Zinc Sulphate Heptahydrate (Zn 21%, S 10%)': { Zn: '21%', S: '10%' },
  'Zinc Sulphate Monohydrate (Zn 33%, S 15%)': { Zn: '33%', S: '15%' },
};

const waterSolubleCompositionMap: Record<string, { N?: string; P_WS?: string; K?: string; K2O?: string; Ca?: string; MgO?: string; S?: string; Zn?: string }> = {
  'Calcium Nitrate (N 15.5%, Ca 18.8%)': { N: '15.5%', P_WS: '0%', K: '0%', Ca: '18.8%' },
  'Mono Ammonium Phosphate (12:61:0)': { N: '12%', P_WS: '61%', K: '0%' },
  'Mono Potassium Phosphate (0:52:34)': { N: '0%', P_WS: '52%', K: '34%' },
  'NPK 12:30:15': { N: '12%', P_WS: '30%', K: '15%' },
  'NPK 12:32:14': { N: '12%', P_WS: '32%', K: '14%' },
  'NPK 13:5:26': { N: '13%', P_WS: '5%', K: '26%' },
  'NPK 13:40:13': { N: '13%', P_WS: '40%', K: '13%' },
  'NPK 18:18:18': { N: '18%', P_WS: '18%', K: '18%' },
  'NPK 19:19:19': { N: '19%', P_WS: '19%', K: '19%' },
  'NPK 20:20:20': { N: '20%', P_WS: '20%', K: '20%' },
  'NPK 6:12:36': { N: '6%', P_WS: '12%', K: '36%' },
  'NPK 7.6:23.5:7.6:3.5 (Zn)': { N: '7.6%', P_WS: '23.5%', K: '7.6%', Zn: '3.5%' },
  'NPK 11:0:37': { N: '11%', P_WS: '0%', K: '37%' },
  'NPK 15:05:30': { N: '15%', P_WS: '5%', K: '30%' },
  'NPK 24:24:24': { N: '24%', P_WS: '24%', K: '24%' },
  'NPK 28:28:0': { N: '28%', P_WS: '28%', K: '0%' },
  'Potassium Magnesium Sulphate (K2O 22%, MgO 18%, S 20%)': { N: '0%', P_WS: '0%', K2O: '22%', MgO: '18%', S: '20%' },
  'Potassium Nitrate (13:0:45)': { N: '13%', P_WS: '0%', K: '45%' },
  'Potassium Sulphate (SOP)(00:00:50)': { N: '0%', P_WS: '0%', K: '50%' },
  'Urea Phosphate (17:44:0)': { N: '17%', P_WS: '44%', K: '0%' },
  'Urea Phosphate with SOP (18:18:18)': { N: '18%', P_WS: '18%', K: '18%' },
};

const fertilizerCategoryOptions = [
  { label: 'Macro Nutrient Fertilizers', value: 'Macro Nutrient Fertilizers' },
  { label: 'Micro Nutrient Fertilizers', value: 'Micro Nutrient Fertilizers' },
  { label: '100% Water Soluble Fertilizers', value: 'Water Soluble Fertilizers' },
];

export const dealerManufacturerImporterOptions = [
  { label: 'Agro Phos (India) Ltd.', value: 'Agro Phos (India) Ltd.' },
  { label: 'Arawali Phosphates Ltd.', value: 'Arawali Phosphates Ltd.' },
  { label: 'Aries Agro Ltd.', value: 'Aries Agro Ltd.' },
  { label: 'Arihant Fertilizers & Chemicals Ltd.', value: 'Arihant Fertilizers & Chemicals Ltd.' },
  { label: 'Arihant Phosphates & Fertilisers Ltd.', value: 'Arihant Phosphates & Fertilisers Ltd.' },
  { label: 'Andhra Fertilizers Limited', value: 'Andhra Fertilizers Limited' },
  { label: 'Asha Phosphates Ltd.', value: 'Asha Phosphates Ltd.' },
  { label: 'Asian Fertilizers Ltd.', value: 'Asian Fertilizers Ltd.' },
  { label: 'Basant Agro Tech (India) Ltd.', value: 'Basant Agro Tech (India) Ltd.' },
  { label: 'BEC Fertilizers', value: 'BEC Fertilizers' },
  { label: 'Bharat Agri Fert & Realty Ltd.', value: 'Bharat Agri Fert & Realty Ltd.' },
  { label: 'Brahmaputra Valley Fertilizer Corporation Ltd. (BVFCL)', value: 'Brahmaputra Valley Fertilizer Corporation Ltd. (BVFCL)' },
  { label: 'Chambal Fertilisers & Chemicals Ltd.', value: 'Chambal Fertilisers & Chemicals Ltd.' },
  { label: 'Coimbatore Pioneer Fertilizers Pvt. Ltd.', value: 'Coimbatore Pioneer Fertilizers Pvt. Ltd.' },
  { label: 'Coromandel International Ltd.', value: 'Coromandel International Ltd.' },
  { label: 'DCM Shriram Ltd.', value: 'DCM Shriram Ltd.' },
  { label: 'Deepak Fertilisers & Petrochemicals Corporation Ltd.', value: 'Deepak Fertilisers & Petrochemicals Corporation Ltd.' },
  { label: 'Dharmaj Crop Guard Ltd.', value: 'Dharmaj Crop Guard Ltd.' },
  { label: 'Fertilizer Corporation of India Ltd. (FCIL)', value: 'Fertilizer Corporation of India Ltd. (FCIL)' },
  { label: 'Godawari Fertilizers & Chemicals Ltd. (GFCL)', value: 'Godawari Fertilizers & Chemicals Ltd. (GFCL)' },
  { label: 'Gujarat Agro Industries Corporation Ltd.', value: 'Gujarat Agro Industries Corporation Ltd.' },
  { label: 'Gujarat Narmada Valley Fertilizers & Chemicals Ltd. (GNFC)', value: 'Gujarat Narmada Valley Fertilizers & Chemicals Ltd. (GNFC)' },
  { label: 'Gujarat State Fertilizers & Chemicals Ltd. (GSFC)', value: 'Gujarat State Fertilizers & Chemicals Ltd. (GSFC)' },
  { label: 'Greenstar Fertilizers Limited', value: 'Greenstar Fertilizers Limited' },
  { label: 'Hindustan Fertilizer Corporation Ltd. (HFCL)', value: 'Hindustan Fertilizer Corporation Ltd. (HFCL)' },
  { label: 'Hindustan Urvarak & Rasayan Ltd. (HURL)', value: 'Hindustan Urvarak & Rasayan Ltd. (HURL)' },
  { label: 'IFFCO-MC Crop Science Pvt. Ltd.', value: 'IFFCO-MC Crop Science Pvt. Ltd.' },
  { label: 'Indian Farmers Fertiliser Cooperative Ltd. (IFFCO)', value: 'Indian Farmers Fertiliser Cooperative Ltd. (IFFCO)' },
  { label: 'Indian Phosphate Ltd.', value: 'Indian Phosphate Ltd.' },
  { label: 'Indian Potash Ltd. (IPL)', value: 'Indian Potash Ltd. (IPL)' },
  { label: 'Jay Shree Chemicals & Fertilisers', value: 'Jay Shree Chemicals & Fertilisers' },
  { label: 'Khaitan Chemicals & Fertilizers Ltd.', value: 'Khaitan Chemicals & Fertilizers Ltd.' },
  { label: 'Krishak Bharati Cooperative Ltd. (KRIBHCO)', value: 'Krishak Bharati Cooperative Ltd. (KRIBHCO)' },
  { label: 'Liberty Phosphate Ltd.', value: 'Liberty Phosphate Ltd.' },
  { label: 'Madras Fertilizers Ltd. (MFL)', value: 'Madras Fertilizers Ltd. (MFL)' },
  { label: 'Mahadhan AgriTech Ltd.', value: 'Mahadhan AgriTech Ltd.' },
  { label: 'Mangalore Chemicals & Fertilizers Ltd. (MCFL)', value: 'Mangalore Chemicals & Fertilizers Ltd. (MCFL)' },
  { label: 'Matix Fertilisers & Chemicals Ltd.', value: 'Matix Fertilisers & Chemicals Ltd.' },
  { label: 'Madhya Bharat Agro Products Ltd.', value: 'Madhya Bharat Agro Products Ltd.' },
  { label: 'Mosaic India Pvt. Ltd.', value: 'Mosaic India Pvt. Ltd.' },
  { label: 'Nagarjuna Fertilizers & Chemicals Ltd.', value: 'Nagarjuna Fertilizers & Chemicals Ltd.' },
  { label: 'Narmada Bio-Chem Limited.', value: 'Narmada Bio-Chem Limited.' },
  { label: 'National Fertilizers Ltd. (NFL)', value: 'National Fertilizers Ltd. (NFL)' },
  { label: 'Paradeep Phosphates Ltd. (PPL)', value: 'Paradeep Phosphates Ltd. (PPL)' },
  { label: 'Ramagundam Fertilizers & Chemicals Ltd. (RFCL)', value: 'Ramagundam Fertilizers & Chemicals Ltd. (RFCL)' },
  { label: 'Rama Phosphates Ltd.', value: 'Rama Phosphates Ltd.' },
  { label: 'Rashtriya Chemicals & Fertilizers Ltd. (RCF)', value: 'Rashtriya Chemicals & Fertilizers Ltd. (RCF)' },
  { label: 'Smartchem Technologies Ltd.', value: 'Smartchem Technologies Ltd.' },
  { label: 'Southern Petrochemical Industries Corporation Ltd. (SPIC)', value: 'Southern Petrochemical Industries Corporation Ltd. (SPIC)' },
  { label: 'Talcher Fertilizers Ltd. (TFL)', value: 'Talcher Fertilizers Ltd. (TFL)' },
  { label: 'Tata Chemicals Ltd.', value: 'Tata Chemicals Ltd.' },
  { label: 'The Andhra Sugars Ltd.', value: 'The Andhra Sugars Ltd.' },
  { label: 'The Fertilisers & Chemicals Travancore Ltd. (FACT)', value: 'The Fertilisers & Chemicals Travancore Ltd. (FACT)' },
  { label: 'The Phosphate Company Ltd.', value: 'The Phosphate Company Ltd.' },
  { label: 'Verde Organic Bio Sciences', value: 'Verde Organic Bio Sciences' },
  { label: 'Yara Fertilisers India Pvt. Ltd.', value: 'Yara Fertilisers India Pvt. Ltd.' },
  { label: 'Zuari Agro Chemicals Ltd.', value: 'Zuari Agro Chemicals Ltd.' },
  { label: 'Other', value: 'Other' },
];

export const waterSolubleTypeGradeOptions = [
  { label: 'Calcium Nitrate (N 15.5%, Ca 18.8%)', value: 'Calcium Nitrate (N 15.5%, Ca 18.8%)' },
  { label: 'Mono Ammonium Phosphate (12:61:0)', value: 'Mono Ammonium Phosphate (12:61:0)' },
  { label: 'Mono Potassium Phosphate (0:52:34)', value: 'Mono Potassium Phosphate (0:52:34)' },
  { label: 'NPK 12:30:15', value: 'NPK 12:30:15' },
  { label: 'NPK 12:32:14', value: 'NPK 12:32:14' },
  { label: 'NPK 13:5:26', value: 'NPK 13:5:26' },
  { label: 'NPK 13:40:13', value: 'NPK 13:40:13' },
  { label: 'NPK 18:18:18', value: 'NPK 18:18:18' },
  { label: 'NPK 19:19:19', value: 'NPK 19:19:19' },
  { label: 'NPK 20:20:20', value: 'NPK 20:20:20' },
  { label: 'NPK 6:12:36', value: 'NPK 6:12:36' },
  { label: 'NPK 7.6:23.5:7.6:3.5 (Zn)', value: 'NPK 7.6:23.5:7.6:3.5 (Zn)' },
  { label: 'NPK 11:0:37', value: 'NPK 11:0:37' },
  { label: 'NPK 15:05:30', value: 'NPK 15:05:30' },
  { label: 'NPK 24:24:24', value: 'NPK 24:24:24' },
  { label: 'NPK 28:28:0', value: 'NPK 28:28:0' },
  { label: 'Potassium Magnesium Sulphate (K2O 22%, MgO 18%, S 20%)', value: 'Potassium Magnesium Sulphate (K2O 22%, MgO 18%, S 20%)' },
  { label: 'Potassium Nitrate (13:0:45)', value: 'Potassium Nitrate (13:0:45)' },
  { label: 'Potassium Sulphate (SOP)(00:00:50)', value: 'Potassium Sulphate (SOP)(00:00:50)' },
  { label: 'Urea Phosphate (17:44:0)', value: 'Urea Phosphate (17:44:0)' },
  { label: 'Urea Phosphate with SOP (18:18:18)', value: 'Urea Phosphate with SOP (18:18:18)' },
  { label: 'Other', value: 'Other' },
];

const compositionFields: FieldConfig[] = [
  { key: 'compositionN', label: 'N %', displayFlag: 'N' },
  { key: 'compositionN_T', label: 'N(T) %', displayFlag: 'N_T' },
  { key: 'compositionN_NO3', label: 'N(NO3) %', displayFlag: 'N_NO3' },
  { key: 'compositionN_NH4', label: 'N(NH4) %', displayFlag: 'N_NH4' },
  { key: 'compositionN_NH2', label: 'N(NH2) %', displayFlag: 'N_NH2' },
  { key: 'compositionN_Urea', label: 'N(Urea) %', displayFlag: 'N_Urea' },
  { key: 'compositionNO3', label: 'NO3 %', displayFlag: 'NO3' },
  { key: 'compositionNH4', label: 'NH4 %', displayFlag: 'NH4' },
  { key: 'compositionNH2', label: 'NH2 %', displayFlag: 'NH2' },
  { key: 'compositionP', label: 'P %', displayFlag: 'P' },
  { key: 'compositionP_T', label: 'P(T) %', displayFlag: 'P_T' },
  { key: 'compositionP_WS', label: 'P(WS) %', displayFlag: 'P_WS' },
  { key: 'compositionP_available', label: 'P(available) %', displayFlag: 'P_available' },
  { key: 'compositionP_available_as_P2O5', label: 'P(Available as P2O5) %', displayFlag: 'P_available_as_P2O5' },
  { key: 'compositionP_CS', label: 'P(CS) %', displayFlag: 'P_CS' },
  { key: 'compositionP2O5', label: 'P2O5 %', displayFlag: 'P2O5' },
  { key: 'compositionP2O5_T', label: 'P2O5(T) %', displayFlag: 'P2O5_T' },
  { key: 'compositionP2O5_WS', label: 'P2O5(WS) %', displayFlag: 'P2O5_WS' },
  { key: 'compositionP2O5_CS', label: 'P2O5(CS) %', displayFlag: 'P2O5_CS' },
  { key: 'compositionK', label: 'K %', displayFlag: 'K' },
  { key: 'compositionK_T', label: 'K(T) %', displayFlag: 'K_T' },
  { key: 'compositionK_WS', label: 'K(WS) %', displayFlag: 'K_WS' },
  { key: 'compositionK2O', label: 'K2O %', displayFlag: 'K2O' },
  { key: 'compositionK2O_T', label: 'K2O(T) %', displayFlag: 'K2O_T' },
  { key: 'compositionS', label: 'S %', displayFlag: 'S' },
  { key: 'compositionCa', label: 'Ca %', displayFlag: 'Ca' },
  { key: 'compositionMg', label: 'Mg %', displayFlag: 'Mg' },
  { key: 'compositionMgO', label: 'MgO %', displayFlag: 'MgO' },
  { key: 'compositionZn', label: 'Zn %', displayFlag: 'Zn' },
  { key: 'compositionFe', label: 'Fe %', displayFlag: 'Fe' },
  { key: 'compositionMn', label: 'Mn %', displayFlag: 'Mn' },
  { key: 'compositionB', label: 'B %', displayFlag: 'B' },
  { key: 'compositionCu', label: 'Cu %', displayFlag: 'Cu' },
  { key: 'compositionZn_EDTA', label: 'Zn-EDTA %', displayFlag: 'Zn_EDTA' },
  { key: 'compositionFe_EDTA', label: 'Fe-EDTA %', displayFlag: 'Fe_EDTA' },
  { key: 'compositionMo', label: 'Mo %', displayFlag: 'Mo' },
  { key: 'compositionCd', label: 'Cd %', displayFlag: 'Cd' },
];

const microNutrientCompositionFields: FieldConfig[] = [
  { key: 'microZn', label: 'Zn %' },
  { key: 'microCu', label: 'Cu %' },
  { key: 'microS', label: 'S %' },
  { key: 'microMn', label: 'Mn %' },
  { key: 'microMg', label: 'Mg %' },
  { key: 'microB', label: 'B %' },
  { key: 'microFe', label: 'Fe %' },
  { key: 'microMo', label: 'Mo %' },
  { key: 'microZn_EDTA', label: 'Zn-EDTA %' },
  { key: 'microFe_EDTA', label: 'Fe-EDTA %' },
  { key: 'microMn_EDTA', label: 'Mn-EDTA %' },
  { key: 'microCd', label: 'Cd %' },
  { key: 'microCl', label: 'Cl %' },
  { key: 'microNi', label: 'Ni %' },
  { key: 'microSi', label: 'Si %' },
  { key: 'microCo', label: 'Co %' },
];

function reorderMicroNutrientFields(fields: FieldConfig[], microNutrientTypeGrade: string): FieldConfig[] {
  const fieldOrderMap: Record<string, string[]> = {
    'Borax (Sodium Tetraborate) (B 10.5%)': ['microB'],
    'Boric Acid (B 17%)': ['microB'],
    'Di-Sodium Octa Borate Tetrahydrate (B 20%)': ['microB'],
    'Di-Sodium Tetra Borate Pentahydrate (B 14.5%)': ['microB'],
    'Di-Sodium Tetra Borate Pentahydrate (B 15%)': ['microB'],
    'Zinc Sulphate Heptahydrate (Zn 21%, S 10%)': ['microZn', 'microS'],
    'Zinc Sulphate Monohydrate (Zn 33%, S 15%)': ['microZn', 'microS'],
    'Magnesium Sulphate (Mg 9.5%, S 12%)': ['microMg', 'microS'],
    'Ferrous Sulphate (Fe 19%, S 10.5%)': ['microFe', 'microS'],
    'Copper Sulphate (Cu 24%, S 12%)': ['microCu', 'microS'],
    'Copper Sulphate Monohydrate (Cu 36%)': ['microCu'],
    'Manganese Sulphate (Mn 30.5%, S 17%)': ['microMn', 'microS'],
    'Mn EDTA (Mn 13%)': ['microMn_EDTA'],
    'Ammonium Molybdate (Mo 52%)': ['microMo'],
    'Chelated Zinc as Zn-EDTA (Zn 12%)': ['microZn_EDTA'],
    'Chelated Iron as Fe-EDTA (Fe 12%)': ['microFe_EDTA'],
  };

  const order = fieldOrderMap[microNutrientTypeGrade];
  if (!order || order.length === 0) {
    return fields;
  }

  const fieldMap = new Map(fields.map(f => [f.key as string, f]));
  const orderedFields: FieldConfig[] = [];
  const remainingFields: FieldConfig[] = [];

  // Add checkboxes first for mobile accessibility
  const checkboxField = fieldMap.get('microNutrientCheckboxes');
  if (checkboxField) {
    orderedFields.push(checkboxField);
  }

  // Add fields in the specified order
  for (const key of order) {
    const field = fieldMap.get(key);
    if (field && field.key !== 'microNutrientCheckboxes') {
      orderedFields.push(field);
    }
  }

  // Add any remaining micro nutrient fields that weren't in the order
  for (const field of fields) {
    if (!order.includes(field.key as string) && field.key !== 'microNutrientCheckboxes') {
      remainingFields.push(field);
    }
  }

  return [...orderedFields, ...remainingFields];
}

function reorderMicroNutrientCheckboxesToTop(fields: FieldConfig[]): FieldConfig[] {
  const checkboxField = fields.find(f => f.key === 'microNutrientCheckboxes');
  const otherFields = fields.filter(f => f.key !== 'microNutrientCheckboxes');
  return checkboxField ? [checkboxField, ...otherFields] : fields;
}

function reorderCompositionFieldsBySelectionOrder(fields: FieldConfig[], compositionDisplayFlags: string, checkboxFieldKey = 'compositionDisplayFlags'): FieldConfig[] {
  const selectedFlags = compositionDisplayFlags.split(',').map(f => f.trim()).filter(Boolean);

  if (selectedFlags.length === 0) {
    return fields;
  }

  const fieldMap = new Map(fields.map(f => [f.key as string, f]));
  const orderedFields: FieldConfig[] = [];
  const remainingFields: FieldConfig[] = [];

  // Add checkbox field first
  const checkboxField = fieldMap.get(checkboxFieldKey);
  if (checkboxField) {
    orderedFields.push(checkboxField);
  }

  // Add composition fields in user's selection order using global compositionFields as source
  for (const flag of selectedFlags) {
    const fieldFromGlobal = compositionFields.find(f => f.displayFlag === flag);
    if (fieldFromGlobal) {
      // Get the actual field from the passed fields array (to preserve any modifications)
      const fieldFromPassed = fieldMap.get(fieldFromGlobal.key as string);
      if (fieldFromPassed) {
        orderedFields.push(fieldFromPassed);
      }
    }
  }

  // Add any remaining fields (non-composition or unselected composition fields) in their original order
  for (const field of fields) {
    if (!orderedFields.includes(field)) {
      remainingFields.push(field);
    }
  }

  return [...orderedFields, ...remainingFields];
}

const microNutrientCheckboxOptions = [
  { key: 'Zn', label: 'Zn' },
  { key: 'Cu', label: 'Cu' },
  { key: 'S', label: 'S' },
  { key: 'Mn', label: 'Mn' },
  { key: 'Mg', label: 'Mg' },
  { key: 'B', label: 'B' },
  { key: 'Fe', label: 'Fe' },
  { key: 'Mo', label: 'Mo' },
  { key: 'Zn_EDTA', label: 'Zn-EDTA' },
  { key: 'Fe_EDTA', label: 'Fe-EDTA' },
  { key: 'Mn_EDTA', label: 'Mn-EDTA' },
  { key: 'Cd', label: 'Cd' },
  { key: 'Cl', label: 'Cl' },
  { key: 'Ni', label: 'Ni' },
  { key: 'Si', label: 'Si' },
  { key: 'Co', label: 'Co' },
];

const waterSolubleCheckboxOptions = [
  { key: 'N', label: 'N' },
  { key: 'N_T', label: 'N(T)' },
  { key: 'N_NO3', label: 'N(NO3)' },
  { key: 'N_NH4', label: 'N(NH4)' },
  { key: 'N_NH2', label: 'N(NH2)' },
  { key: 'N_Urea', label: 'N(Urea)' },
  { key: 'NO3', label: 'NO3' },
  { key: 'NH4', label: 'NH4' },
  { key: 'NH2', label: 'NH2' },
  { key: 'P', label: 'P' },
  { key: 'P_T', label: 'P(T)' },
  { key: 'P_WS', label: 'P(WS)' },
  { key: 'P_available', label: 'P(available)' },
  { key: 'P_available_as_P2O5', label: 'P(Available as P2O5)' },
  { key: 'P_CS', label: 'P(CS)' },
  { key: 'P2O5', label: 'P2O5' },
  { key: 'P2O5_T', label: 'P2O5(T)' },
  { key: 'P2O5_WS', label: 'P2O5(WS)' },
  { key: 'P2O5_CS', label: 'P2O5(CS)' },
  { key: 'K', label: 'K' },
  { key: 'K_T', label: 'K(T)' },
  { key: 'K_WS', label: 'K(WS)' },
  { key: 'K2O', label: 'K2O' },
  { key: 'K2O_T', label: 'K2O(T)' },
  { key: 'Ca', label: 'Ca' },
  { key: 'Mg', label: 'Mg' },
  { key: 'MgO', label: 'MgO' },
  { key: 'S', label: 'S' },
  { key: 'Fe', label: 'Fe' },
  { key: 'Mn', label: 'Mn' },
  { key: 'B', label: 'B' },
  { key: 'Cu', label: 'Cu' },
  { key: 'Zn', label: 'Zn' },
  { key: 'Zn_EDTA', label: 'Zn-EDTA' },
  { key: 'Fe_EDTA', label: 'Fe-EDTA' },
  { key: 'Mo', label: 'Mo' },
  { key: 'Cd', label: 'Cd' },
];

const compositionDisplayOptions = [
  { key: 'N', label: 'N', group: 'N' },
  { key: 'N_T', label: 'N(T)', group: 'N' },
  { key: 'P', label: 'P', group: 'P' },
  { key: 'P_T', label: 'P(T)', group: 'P' },
  { key: 'P_WS', label: 'P(WS)', group: 'P' },
  { key: 'P_available', label: 'P(available)', group: 'P' },
  { key: 'P_available_as_P2O5', label: 'P(Available as P2O5)', group: 'P' },
  { key: 'P_CS', label: 'P(CS)', group: 'P' },
  { key: 'P2O5', label: 'P2O5', group: 'P2O5' },
  { key: 'P2O5_T', label: 'P2O5(T)', group: 'P2O5' },
  { key: 'P2O5_WS', label: 'P2O5(WS)', group: 'P2O5' },
  { key: 'P2O5_CS', label: 'P2O5(CS)', group: 'P2O5' },
  { key: 'K', label: 'K', group: 'K' },
  { key: 'K_T', label: 'K(T)', group: 'K' },
  { key: 'K_WS', label: 'K(WS)', group: 'K' },
  { key: 'K2O', label: 'K2O', group: 'K' },
  { key: 'K2O_T', label: 'K2O(T)', group: 'K' },
  { key: 'Mg', label: 'Mg', group: 'Other' },
  { key: 'S', label: 'S', group: 'Other' },
  { key: 'Ca', label: 'Ca', group: 'Other' },
];

const fertilizerFieldSections: SectionConfig[] = [
  {
    title: 'INSPECTOR DETAILS',
    fields: [
      { key: 'officerName', label: 'INSPECTOR NAME' },
      { key: 'qualification', label: 'QUALIFICATION', type: 'select', options: QUALIFICATION_OPTIONS },
      { key: 'manualQualification', label: 'ENTER QUALIFICATION', placeholder: 'Enter qualification' },
      { key: 'designation', label: 'DESIGNATION', type: 'select', options: designationOptions },
      { key: 'office', label: 'OFFICE', placeholder: 'Enter Office', condition: (values) => isAssistantDirectorOfAgricultureT(values.designation) },
      { key: 'district', label: 'DISTRICT', type: 'select', options: withOthersOption(TELANGANA_DISTRICTS.map(d => ({ label: d, value: d }))) },
      { key: 'manualDistrict', label: 'ENTER DISTRICT NAME', placeholder: 'Enter district name' },
      { key: 'manualDivision', label: 'DIVISION', placeholder: 'Enter Division Name', condition: (values) => isAssistantDirectorOfAgriculture(values.designation) && !isAssistantDirectorOfAgricultureT(values.designation) },
      { key: 'division', label: 'DIVISION', type: 'select', options: [], condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'customDivision', label: 'ENTER DIVISION NAME', placeholder: 'Enter Division Name', condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) && values.division === 'Others' },
      { key: 'mandal', label: 'MANDAL', type: 'select', options: [], dynamicLabel: true, condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'manualMandal', label: 'ENTER MANDAL NAME', placeholder: 'Enter mandal name', condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'placeOfCollectionMandal', label: 'PLACE OF COLLECTION (MANDAL)', type: 'select', options: [], condition: (values) => isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'manualPlaceOfCollection', label: 'ENTER PLACE OF COLLECTION / MANDAL NAME', placeholder: 'Enter place of collection / mandal name', condition: (values) => isAssistantDirectorOfAgriculture(values.designation) && values.placeOfCollectionMandal === 'Others' },
      { key: 'pinCode', label: 'PIN CODE', placeholder: 'Enter PIN Code' },
      { key: 'placeOfCollection', label: 'PLACE OF COLLECTION', condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'date', label: 'DATE', type: 'date' },
    ],
  },
  {
    title: 'SAMPLE DETAILS',
    fields: [
      { key: 'no', label: 'NO.', placeholder: 'Enter Form No' },
      { key: 'sampleCode', label: 'CODE NO. OF SAMPLE', placeholder: 'Enter Sample Code' },
      { key: 'samplingDate', label: 'DATE OF SAMPLING', type: 'date' },
      { key: 'fertilizerCategory', label: 'FERTILIZER CATEGORY', type: 'select', options: fertilizerCategoryOptions },
      { key: 'fertilizerTypeGrade', label: 'NAME AND GRADE OF FERTILIZER', type: 'select', options: fertilizerTypeGradeOptions },
      { key: 'manualFertilizerTypeGrade', label: 'ENTER FERTILIZER TYPE AND GRADE', placeholder: 'Enter fertilizer type and grade' },
      { key: 'microNutrientTypeGrade', label: 'NAME AND GRADE OF MICRO NUTRIENT', type: 'select', options: microNutrientTypeGradeOptions },
      { key: 'manualMicroNutrientTypeGrade', label: 'ENTER MICRO NUTRIENT TYPE AND GRADE', placeholder: 'Enter micro nutrient type and grade' },
      { key: 'waterSolubleTypeGrade', label: 'NAME AND GRADE OF WATER SOLUBLE FERTILIZER', type: 'select', options: waterSolubleTypeGradeOptions },
      { key: 'manualWaterSolubleTypeGrade', label: 'ENTER WATER SOLUBLE FERTILIZER TYPE AND GRADE', placeholder: 'Enter water soluble fertilizer type and grade' },
      { key: 'dealerManufacturerImporterName', label: 'NAME OF DEALER/MANUFACTURER/IMPORTER', type: 'select', options: dealerManufacturerImporterOptions },
      { key: 'manualDealerManufacturerImporterName', label: 'ENTER DEALER/MANUFACTURER/IMPORTER NAME', placeholder: 'Enter dealer/manufacturer/importer name' },
      { key: 'batchDetails', label: 'BATCH NO. AND DATE OF MANUFACTURE/IMPORT' },
      { key: 'stockReceiptDate', label: 'DATE OF RECEIPT OF STOCK', type: 'date' },
      { key: 'wholesalerSource', label: 'WHOLESALER/ SOURCE', type: 'textarea', placeholder: 'Enter wholesaler/source name' },
      { key: 'stockPosition', label: 'STOCK POSITION OF LOT', placeholder: 'Eg: 50 Bags @ 50 Kgs' },
      { key: 'physicalCondition', label: 'PHYSICAL CONDITION OF SAMPLE', type: 'select', options: physicalConditionOptions },
      { key: 'bagSource', label: 'SAMPLES DRAWN FROM OPEN BAGS / STITCHED BAGS / BULK', type: 'select', options: bagSourceOptions },
    ],
  },
  {
    title: 'COMPOSITION',
    fields: [
      { key: 'microNutrientCheckboxes', label: 'MICRO NUTRIENT COMPOSITION', type: 'micro-nutrient-checkboxes' },
      { key: 'waterSolubleCheckboxes', label: 'WATER SOLUBLE COMPOSITION', type: 'water-soluble-checkboxes' },
      { key: 'compositionDisplayFlags', label: 'SELECT COMPOSITION AS ON BAG', type: 'composition-checkboxes' },
      ...compositionFields,
      ...microNutrientCompositionFields,
      { key: 'composition', label: 'ADDITIONAL COMPOSITION REMARKS', type: 'textarea' },
    ],
  },
  {
    title: 'DEALER DETAILS',
    fields: [
      { key: 'dealerName', label: 'DEALER / PARTY NAME', placeholder: 'Firm Name' },
      { key: 'dealerAddress', label: 'DEALER / PARTY ADDRESS', type: 'textarea', placeholder: 'D.No, Road, Village' },
      { key: 'authorizationNumber', label: 'LETTER OF AUTHORIZATION NUMBER', placeholder: 'Enter License No:' },
    ],
  },
];

export function FertilizerStatutoryPdfTool({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { dealers: directoryDealers } = useDealers('fertilizer');
  const { targets: sampleTargets } = useSampleTargets('fertilizer');

  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    setValues((current) => {
      const next = {
        ...current,
        dealerName: dealer.dealer_name,
        dealerAddress: dealerAddressLine(dealer),
        authorizationNumber: dealer.license_number || current.authorizationNumber,
      };
      next.dealerNameAddress = buildDealerNameAddress(next);
      return next;
    });
  };
  const draftsKey = user ? `${DRAFTS_KEY}_${user.id}` : DRAFTS_KEY;
  const [watermarkEnabled, setWatermarkEnabled] = useState(() => {
    try {
      const stored = safeStorage.getItem('tiryani-watermark-enabled');
      return stored === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'tiryani-watermark-enabled') {
        setWatermarkEnabled(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const [error, setError] = useState<string | null>(null);
  const [formType, setFormType] = useState<FertilizerStatutoryFormType>('J');
  const [showInstructionModal, setShowInstructionModal] = useState(true);
  const [showCoveringLetterModal, setShowCoveringLetterModal] = useState(false);

  const [showDownloadAllDialog, setShowDownloadAllDialog] = useState(false);
  const [addToCoveringLetterChecked, setAddToCoveringLetterChecked] = useState(true);

  useOfficerJurisdictionAutofill((defaults) => {
    setValues((prev) =>
      patchEmptyOfficerFields(prev as unknown as Record<string, unknown>, defaults, {
        officerName: 'officerName',
        designation: 'designation',
        qualification: 'qualification',
        phone: 'officerPhone',
        district: 'district',
        division: 'division',
        mandal: 'mandal',
        pinCode: 'pinCode',
      }) as unknown as FertilizerPdfValues
    );
  });
  const [values, setValues] = useState<FertilizerPdfValues>(() => {
    try {
      const saved = safeStorage.getItem(STORAGE_KEY);
      const loaded = saved ? { ...initialFertilizerPdfValues, ...JSON.parse(saved) } : initialFertilizerPdfValues;
      // Also restore saved covering letter details from tiryani-covering-letter-details if available
      try {
        const savedCL = safeStorage.getItem('tiryani-covering-letter-details');
        if (savedCL) {
          const parsedCL = JSON.parse(savedCL);
          if (parsedCL.year) loaded.financialYear = parsedCL.year;
          if (parsedCL.letterNumber) loaded.letterNumber = parsedCL.letterNumber;
          if (parsedCL.letterDate) loaded.letterDate = parsedCL.letterDate;
          if (parsedCL.authorityType) loaded.authorityType = parsedCL.authorityType;
          if (parsedCL.daoMemoNumber) loaded.memoNumber = parsedCL.daoMemoNumber;
          if (parsedCL.daoMemoDate) loaded.memoDate = parsedCL.daoMemoDate;
          if (parsedCL.division) {
            const divisionMatch = loaded.district && loaded.district !== 'Others'
              ? getDivisionsForDistrict(loaded.district).find((d) => d.toLowerCase() === String(parsedCL.division).toLowerCase())
              : undefined;
            if (divisionMatch) {
              loaded.division = divisionMatch;
            } else {
              loaded.division = 'Others';
              loaded.customDivision = parsedCL.division;
            }
          }
          if (parsedCL.officePhone) loaded.officerPhone = parsedCL.officePhone;
        }
      } catch {}
      // Only reset compositionDisplayFlags to empty for new forms (no saved data)
      if (!saved) {
        loaded.compositionDisplayFlags = '';
      }
      return normalizeFertilizerValues(loaded);
    } catch (error) {
      console.error('Error loading saved values:', error);
      return initialFertilizerPdfValues;
    }
  });

  const memoizedCoveringLetterDetails = useMemo(() => ({
    financialYear: values.financialYear,
    letterNumber: values.letterNumber,
    letterDate: values.letterDate,
    authorityType: values.authorityType,
    memoNumber: values.memoNumber,
    memoDate: values.memoDate,
    division: values.division === 'Others' ? values.customDivision : values.division,
    officerPhone: values.officerPhone,
  }), [
    values.financialYear,
    values.letterNumber,
    values.letterDate,
    values.authorityType,
    values.memoNumber,
    values.memoDate,
    values.division,
    values.customDivision,
    values.officerPhone,
  ]);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ url: string; name: string } | null>(null);
  const closePdfPreview = () => {
    if (pdfPreview?.url.startsWith('blob:')) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  };
  const [message, setMessage] = useState<string | null>(null);
  const [placeOfCollectionMandals, setPlaceOfCollectionMandals] = useState<string[]>([]);
  const isSavingDraft = useRef(false);
  const formScrollRef = useRef<HTMLDivElement>(null);
  const [savedDrafts, setSavedDrafts] = useState<SavedFertilizerDraft[]>(() => {
    try {
      return loadFertilizerDrafts(draftsKey);
    } catch (error) {
      console.error('Error loading fertilizer drafts:', error);
      return [];
    }
  });

  useEffect(() => {
    setSavedDrafts(loadFertilizerDrafts(draftsKey));
    setSelectedDraftName('');
  }, [draftsKey]);
  const [selectedDraftName, setSelectedDraftName] = useState('');
  const [busyAction, setBusyAction] = useState<'preview' | 'download' | 'downloadAll' | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set(showCoveringLetter ? ['COVERING LETTER DETAILS'] : []));
  const allFields = useMemo(() => fertilizerFieldSections, []);
  const { toasts, removeToast, showSuccess, showInfo, showReset, showSaved, showDeleted, showLoaded } = useToast();
  const [confirmAction, setConfirmAction] = useState<{ title: string; message?: string; action: () => void } | null>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);

  // Apply effective location values for Assistant Director of Agriculture
  const documentValues = useMemo(() => {
    if (!isAssistantDirectorOfAgriculture(values.designation)) {
      // Keep Place in sync with the selected mandal so restored drafts and
      // any non-dropdown mandal entry still populate the PDF signature block.
      const mandalPlace = effectiveLocationValue(values.mandal, values.manualMandal);
      return mandalPlace && mandalPlace !== values.place ? { ...values, place: mandalPlace } : values;
    }
    const district = effectiveLocationValue(values.district, values.manualDistrict);
    const division = values.manualDivision.trim();
    const placeOfCollection = effectiveLocationValue(values.placeOfCollectionMandal, values.manualPlaceOfCollection);
    return { 
      ...values, 
      district, 
      manualDistrict: '', 
      division: division, 
      mandal: division, 
      manualDivision: division, 
      placeOfCollectionMandal: placeOfCollection, 
      manualPlaceOfCollection: '',
      place: placeOfCollection || values.place,
      premisesLocation: placeOfCollection || values.premisesLocation
    };
  }, [values]);

  // Fetch mandals for Place of Collection when ADA and district changes (for ADA, load based on District like MAO)
  useEffect(() => {
    if (isAssistantDirectorOfAgriculture(values.designation) && values.district && values.district !== 'Others') {
      setPlaceOfCollectionMandals(getMandalsForDistrict(values.district));
    } else {
      setPlaceOfCollectionMandals([]);
    }
  }, [values.designation, values.district]);

  useEffect(() => {
    try {
      safeStorage.setItem(STORAGE_KEY, JSON.stringify(values));
    } catch (error) {
      console.error('Error in useEffect:', error);
      setError('Failed to save form data to localStorage');
    }
  }, [values]);

  const validateAllFieldsFilled = (action: string) => {
    const empty = validateAllModuleFields(formScrollRef.current ?? document);
    if (!empty.length) return true;
    const names = empty.slice(0, 8).map((f) => f.label);
    setMessage(`Please fill all fields before ${action}. Empty: ${names.join(', ')}${empty.length > 8 ? ` and ${empty.length - 8} more` : ''}.`);
    return false;
  };

  // Error boundary for rendering
  if (error) {
    console.error('FertilizerStatutoryPdfTool error:', error);
    return (
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-4">
        <div className="max-w-md rounded-lg bg-white dark:bg-slate-900 p-6 shadow-xl">
          <h3 className="text-lg font-bold text-red-600 dark:text-red-300 mb-2">Error Loading Fertilizer Form</h3>
          <p className="text-sm text-slate-700 dark:text-slate-200 mb-4">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
          >
            Reload Page
          </button>
          <button
            onClick={onClose}
            className="ml-2 rounded-lg bg-slate-200 dark:bg-slate-700 px-4 py-2 text-sm font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const setField = (key: keyof FertilizerPdfValues, value: string) => {
    // Validate officer phone number (10 digits)
    if (key === 'officerPhone' && value && !/^\d{10}$/.test(value)) {
      // Only validate if not empty and not exactly 10 digits
      if (value.length > 0 && value.length !== 10) {
        // Allow typing but show warning if invalid
        console.warn('Officer phone must be 10 digits');
      }
    }
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (key === 'district') {
        next.pinCode = '';
      } else if (key === 'mandal' || key === 'manualMandal') {
        const resolvedDist = next.district === 'Others' ? next.manualDistrict : next.district;
        const resolvedMandal = key === 'mandal' ? (value === 'Others' ? '' : value) : value;
        const mappedPin = getPincodeForMandal(resolvedDist, resolvedMandal);
        if (mappedPin) next.pinCode = mappedPin;
      }
      if (key === 'fertilizerTypeGrade' && (!current.nameGrade || current.nameGrade === current.fertilizerTypeGrade)) {
        next.nameGrade = value;
      }
      if (key === 'nameGrade' && (!current.fertilizerTypeGrade || current.fertilizerTypeGrade === current.nameGrade)) {
        next.fertilizerTypeGrade = value;
      }
      if (key === 'sampleCode' && (!current.codeNumber || current.codeNumber === current.sampleCode)) {
        next.codeNumber = value;
      }
      if (key === 'codeNumber' && (!current.sampleCode || current.sampleCode === current.codeNumber)) {
        next.sampleCode = value;
      }
      if (key === 'dealerName' || key === 'dealerAddress' || key === 'district' || key === 'mandal' || key === 'manualDistrict' || key === 'manualMandal') {
        next.dealerNameAddress = buildDealerNameAddress(next);
      }
      if (key === 'officerName' || key === 'designation' || key === 'qualification' || key === 'manualQualification' || key === 'district' || key === 'mandal' || key === 'manualDistrict' || key === 'manualMandal' || key === 'manualDivision' || key === 'office' || key === 'pinCode') {
        const resolvedQualification = next.qualification === 'Others' ? next.manualQualification : next.qualification;
        const officerNameWithQualification = next.officerName && resolvedQualification 
          ? `${next.officerName}, ${resolvedQualification}`
          : next.officerName;
        const isADA = isAssistantDirectorOfAgriculture(next.designation);
        const isADAT = isAssistantDirectorOfAgricultureT(next.designation);
        const resolvedLocation = isADAT
          ? (next.office || '').trim()
          : isADA
            ? next.manualDivision.trim()
            : (next.mandal === 'Others' ? next.manualMandal : next.mandal);
        const resolvedDistrict = next.district === 'Others' ? next.manualDistrict : next.district;
        const locationLabel = isADAT ? '' : isADA ? 'Division' : 'Mandal';
        const locationLine = [resolvedLocation, locationLabel].filter(Boolean).join(' ');
        const districtWithPinCode = next.pinCode ? `${resolvedDistrict} -${next.pinCode}` : resolvedDistrict;
        const inspectorDesignation = isADA ? `${statutoryDesignationDisplay(next.designation)} / Fertilizer Inspector` : 'Mandal Agriculture Officer / Fertilizer Inspector';
        const fromDesignation = isADA ? statutoryDesignationDisplay(next.designation) : 'Mandal Agriculture Officer';
        const inspectorAddress = [officerNameWithQualification, inspectorDesignation, locationLine, districtWithPinCode].filter(Boolean).join('\n');
        const fromAddress = [officerNameWithQualification, fromDesignation, locationLine, districtWithPinCode].filter(Boolean).join('\n');
        next.inspectorNameAddress = inspectorAddress;
        next.fromAddress = fromAddress;
        next.forwardReportAddress = inspectorAddress;
      }
      if (key === 'district') {
        next.mandal = '';
        next.manualDistrict = '';
        next.manualMandal = '';
        next.manualDivision = '';
        next.division = '';
        next.customDivision = '';
        next.placeOfCollectionMandal = '';
        next.manualPlaceOfCollection = '';
      }
      if (key === 'division') {
        next.customDivision = '';
      }
      if (key === 'mandal') {
        next.manualMandal = '';
        next.manualDivision = '';
        next.placeOfCollectionMandal = '';
        next.manualPlaceOfCollection = '';
        // Auto-populate place field with mandal value
        if (value && value !== 'Others') {
          next.place = value;
          // Also auto-populate placeOfCollection if ADA is selected
          if (isAssistantDirectorOfAgriculture(current.designation)) {
            next.placeOfCollection = value;
          }
        }
      }
      if (key === 'manualMandal') {
        // Auto-populate place field with manual mandal value
        if (value) {
          next.place = value;
          // Also auto-populate placeOfCollection if ADA is selected
          if (isAssistantDirectorOfAgriculture(current.designation)) {
            next.placeOfCollection = value;
          }
        }
      }
      if (key === 'manualDivision') {
        // Auto-populate placeOfCollection with manual division value
        if (value) {
          next.placeOfCollection = value;
        }
      }
      if (key === 'placeOfCollectionMandal') {
        next.manualPlaceOfCollection = '';
        // Auto-populate placeOfCollection with selected mandal
        if (value && value !== 'Others') {
          next.placeOfCollection = value;
        }
      }
      if (key === 'manualPlaceOfCollection') {
        // Auto-populate placeOfCollection with manual value
        if (value) {
          next.placeOfCollection = value;
        }
      }
      if (key === 'designation') {
        // When switching to ADA, clear mandal/division fields
        if (isAssistantDirectorOfAgriculture(value) && !isAssistantDirectorOfAgriculture(current.designation)) {
          next.mandal = '';
          next.manualMandal = '';
          next.placeOfCollectionMandal = '';
          next.manualPlaceOfCollection = '';
        }
        // Prefill OFFICE for Asst. Director of Agriculture (T)
        if (isAssistantDirectorOfAgricultureT(value)) {
          next.office = ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT;
        }
        // When switching away from ADA, clear ADA-specific fields
        if (!isAssistantDirectorOfAgriculture(value) && isAssistantDirectorOfAgriculture(current.designation)) {
          next.manualDivision = '';
          next.office = '';
          next.placeOfCollectionMandal = '';
          next.manualPlaceOfCollection = '';
        }
      }
      if (key === 'date') {
        // Auto-populate samplingDate and Financial Year from date field
        if (value && (!current.samplingDate || current.samplingDate === current.date)) {
          next.samplingDate = value;
        }
        const nextFy = resolveFinancialYearFromDate(value);
        if (nextFy) {
          next.financialYear = nextFy;
        }
      }
      if (key === 'samplingDate') {
        const nextFy = resolveFinancialYearFromDate(value);
        if (nextFy) {
          next.financialYear = nextFy;
        }
      }
      if (key === 'fertilizerTypeGrade') {
        // Clear manual field when switching from Other
        if (value !== 'Other') {
          next.manualFertilizerTypeGrade = '';
        }
        // No auto-population for macro nutrient fertilizers
      }
      if (key === 'waterSolubleTypeGrade') {
        // Clear manual field when switching from Other
        if (value !== 'Other') {
          next.manualWaterSolubleTypeGrade = '';
        }
        // Clear all water soluble composition fields first
        next.compositionN = '';
        next.compositionN_T = '';
        next.compositionN_NO3 = '';
        next.compositionN_NH4 = '';
        next.compositionN_NH2 = '';
        next.compositionN_Urea = '';
        next.compositionNO3 = '';
        next.compositionNH4 = '';
        next.compositionNH2 = '';
        next.compositionP = '';
        next.compositionP_T = '';
        next.compositionP_WS = '';
        next.compositionP_available = '';
        next.compositionP_available_as_P2O5 = '';
        next.compositionP_CS = '';
        next.compositionP2O5 = '';
        next.compositionP2O5_T = '';
        next.compositionP2O5_WS = '';
        next.compositionP2O5_CS = '';
        next.compositionK = '';
        next.compositionK_T = '';
        next.compositionK_WS = '';
        next.compositionK2O = '';
        next.compositionK2O_T = '';
        next.compositionS = '';
        next.compositionCa = '';
        next.compositionMg = '';
        next.compositionMgO = '';
        next.compositionZn = '';
        next.compositionFe = '';
        next.compositionMn = '';
        next.compositionB = '';
        next.compositionCu = '';
        next.compositionZn_EDTA = '';
        next.compositionFe_EDTA = '';
        next.compositionMo = '';
        next.compositionCd = '';
        // Auto-populate only relevant water soluble composition from selected fertilizer
        if (value && waterSolubleCompositionMap[value]) {
          const composition = waterSolubleCompositionMap[value];
          if (composition.N) next.compositionN = composition.N;
          if (composition.P_WS) next.compositionP_WS = composition.P_WS;
          if (composition.K) next.compositionK = composition.K;
          if (composition.K2O) next.compositionK2O = composition.K2O;
          if (composition.S) next.compositionS = composition.S;
          if (composition.Ca) next.compositionCa = composition.Ca;
          if (composition.MgO) next.compositionMgO = composition.MgO;
          if (composition.Zn) next.compositionZn = composition.Zn;
          // Auto-tick relevant water soluble checkboxes only if value > 0
          const checkedNutrients: string[] = [];
          if (composition.N && composition.N !== '0%' && composition.N !== '0') checkedNutrients.push('N');
          if (composition.P_WS && composition.P_WS !== '0%' && composition.P_WS !== '0') checkedNutrients.push('P_WS');
          if (composition.K && composition.K !== '0%' && composition.K !== '0') checkedNutrients.push('K');
          if (composition.K2O && composition.K2O !== '0%' && composition.K2O !== '0') checkedNutrients.push('K2O');
          if (composition.S && composition.S !== '0%' && composition.S !== '0') checkedNutrients.push('S');
          if (composition.Ca && composition.Ca !== '0%' && composition.Ca !== '0') checkedNutrients.push('Ca');
          if (composition.MgO && composition.MgO !== '0%' && composition.MgO !== '0') checkedNutrients.push('MgO');
          if (composition.Zn && composition.Zn !== '0%' && composition.Zn !== '0') checkedNutrients.push('Zn');
          next.waterSolubleCheckboxes = checkedNutrients.join(',');
        } else {
          next.waterSolubleCheckboxes = '';
        }
      }
      if (key === 'microNutrientTypeGrade') {
        // Clear manual field when switching from Other
        if (value !== 'Other') {
          next.manualMicroNutrientTypeGrade = '';
        }
        // Clear all micro nutrient composition fields first
        next.microZn = '';
        next.microCu = '';
        next.microS = '';
        next.microMn = '';
        next.microMg = '';
        next.microB = '';
        next.microFe = '';
        next.microMo = '';
        next.microZn_EDTA = '';
        next.microFe_EDTA = '';
        next.microMn_EDTA = '';
        next.microCd = '';
        next.microCl = '';
        next.microNi = '';
        next.microSi = '';
        next.microCo = '';
        // Auto-populate only relevant micro nutrient composition from selected fertilizer
        if (value && microNutrientCompositionMap[value]) {
          const composition = microNutrientCompositionMap[value];
          if (composition.Zn) next.microZn = composition.Zn;
          if (composition.Cu) next.microCu = composition.Cu;
          if (composition.S) next.microS = composition.S;
          if (composition.Mn) next.microMn = composition.Mn;
          if (composition.Mg) next.microMg = composition.Mg;
          if (composition.B) next.microB = composition.B;
          if (composition.Fe) next.microFe = composition.Fe;
          if (composition.Mo) next.microMo = composition.Mo;
          if (composition.Zn_EDTA) next.microZn_EDTA = composition.Zn_EDTA;
          if (composition.Fe_EDTA) next.microFe_EDTA = composition.Fe_EDTA;
          if (composition.Mn_EDTA) next.microMn_EDTA = composition.Mn_EDTA;
          if (composition.Cd) next.microCd = composition.Cd;
          // Auto-tick relevant micro nutrient checkboxes
          const checkedNutrients: string[] = [];
          if (composition.Zn) checkedNutrients.push('Zn');
          if (composition.Cu) checkedNutrients.push('Cu');
          if (composition.S) checkedNutrients.push('S');
          if (composition.Mn) checkedNutrients.push('Mn');
          if (composition.Mg) checkedNutrients.push('Mg');
          if (composition.B) checkedNutrients.push('B');
          if (composition.Fe) checkedNutrients.push('Fe');
          if (composition.Mo) checkedNutrients.push('Mo');
          if (composition.Zn_EDTA) checkedNutrients.push('Zn_EDTA');
          if (composition.Fe_EDTA) checkedNutrients.push('Fe_EDTA');
          if (composition.Mn_EDTA) checkedNutrients.push('Mn_EDTA');
          if (composition.Cd) checkedNutrients.push('Cd');
          next.microNutrientCheckboxes = checkedNutrients.join(',');
        } else {
          // Clear checkboxes when Other is selected
          next.microNutrientCheckboxes = '';
        }
      }
      if (key === 'dealerManufacturerImporterName') {
        // Clear manual field when switching from Other
        if (value !== 'Other') {
          next.manualDealerManufacturerImporterName = '';
        }
      }
      if (key === 'fertilizerCategory') {
        // Clear fertilizer type/grade fields when switching categories
        next.fertilizerTypeGrade = '';
        next.manualFertilizerTypeGrade = '';
        next.microNutrientTypeGrade = '';
        next.manualMicroNutrientTypeGrade = '';
        next.waterSolubleTypeGrade = '';
        next.manualWaterSolubleTypeGrade = '';
      }
      return next;
    });
  };

  const saveDraft = () => {
    // Prevent race conditions from rapid clicks
    if (isSavingDraft.current) {
      return;
    }
    
    // Use CODE NO. OF SAMPLE as the draft identifier
    const code = (values.sampleCode || values.codeNumber || '').trim();
    
    if (!code) {
      showInfo('Please enter CODE NO. OF SAMPLE', 'CODE NO. OF SAMPLE is required to save draft.', 4000);
      return;
    }
    
    isSavingDraft.current = true;
    try {
      // Exclude covering letter fields from draft - they are independently persisted
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone, ...draftValues } = values;
      const isExisting = savedDrafts.some((item) => item.name.trim().toLowerCase() === code.toLowerCase());
      const nextDrafts = upsertFertilizerDraft(savedDrafts, { name: code, values: draftValues, updatedAt: String(Date.now()) });
      safeStorage.setItem(draftsKey, JSON.stringify(nextDrafts));
      setSavedDrafts(nextDrafts);
      setSelectedDraftName(code);
      if (isExisting) {
        showSaved('Draft Updated Successfully', `Draft updated for sample code ${code}`, 4000);
      } else {
        showSaved('Draft Saved Successfully', `Draft saved as ${code}`, 4000);
      }
    } finally {
      isSavingDraft.current = false;
    }
  };

  const resetDraft = () => {
    setConfirmAction({
      title: 'Reset fertilizer form draft?',
      message: 'All entered data will be cleared.',
      action: () => {
        setValues(initialFertilizerPdfValues);
        safeStorage.removeItem(STORAGE_KEY);
        setSelectedDraftName('');
        setPreviewError(null);
        setResetSpinKey((key) => key + 1);
        showReset('Draft Reset Successfully', 'All entered data has been cleared successfully.', 4000);
      },
    });
  };

  const loadDraft = (name: string) => {
    // Use case-insensitive comparison for loading
    const draft = savedDrafts.find((item) => item.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (!draft) return;
    // Preserve current covering letter details - they are independently persisted
    const { financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone } = values;
    setValues(normalizeFertilizerValues({ 
      ...initialFertilizerPdfValues, 
      ...draft.values,
      // Restore covering letter details
      financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone 
    }));
    setSelectedDraftName(draft.name);
    setPreviewError(null);
    showLoaded('Draft Loaded Successfully', 'Your saved draft has been loaded successfully.', 4000);
  };

  const deleteDraft = () => {
    const name = (selectedDraftName || values.sampleCode || values.codeNumber || '').trim();
    if (!name) {
      showInfo('No Draft Found', 'There is no saved draft to delete.', 4000);
      return;
    }
    setConfirmAction({
      title: `Delete saved draft "${name}"?`,
      message: 'The saved draft will be removed permanently.',
      action: () => {
        // Use case-insensitive comparison for deletion
        const nextDrafts = savedDrafts.filter((item) => item.name.trim().toLowerCase() !== name.toLowerCase());
        safeStorage.setItem(draftsKey, JSON.stringify(nextDrafts));
        setSavedDrafts(nextDrafts);
        // Clear auto-save storage to prevent the deleted draft from reappearing
        safeStorage.removeItem(STORAGE_KEY);
        // Reset ALL draft-owned state to initial values (excluding covering letter details)
        setValues(initialFertilizerPdfValues);
        setSelectedDraftName('');
        showDeleted('Draft Deleted Successfully', 'The saved draft has been deleted permanently.', 4000);
      },
    });
  };

  const completePreviewPdf = async (type = formType) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.mandal, // mandal field stores Division for ADA
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.placeOfCollectionMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusyAction('preview');
    setPreviewError(null);
    const mobileTab = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? window.open('', '_blank') : null;
    try {
      const doc = await generateFertilizerStatutoryPdf(type, documentValues, watermarkEnabled);
      const fileName = getFertilizerPdfFileName(type, documentValues);
      const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      if (mobileTab) {
        mobileTab.opener = null;
        mobileTab.location.href = blobUrl;
      } else {
        setPdfPreview({ url: blobUrl, name: fileName });
      }
      setFormType(type);
      showInfo('Preview Opened', mobileTab ? 'PDF preview opened in a new tab.' : 'PDF preview opened.', 4000);
    } catch (error) {
      console.error('Unable to preview fertilizer PDF:', error);
      setPreviewError('PDF preview could not open. Please try downloading the PDF instead.');
    } finally {
      setBusyAction(null);
    }
  };

  const previewPdf = async (type = formType) => {
    await completePreviewPdf(type);
  };

  const completePreviewAllPdf = async () => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.mandal, // mandal field stores Division for ADA
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.placeOfCollectionMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusyAction('preview');
    setPreviewError(null);
    const mobileTab = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? window.open('', '_blank') : null;
    try {
      const doc = await generateAllFertilizerStatutoryPdf(documentValues, watermarkEnabled);
      const fileName = getAllFertilizerPdfFileName(documentValues);
      const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      if (mobileTab) {
        mobileTab.opener = null;
        mobileTab.location.href = blobUrl;
      } else {
        setPdfPreview({ url: blobUrl, name: fileName });
      }
      showInfo('Preview Opened', mobileTab ? 'All forms preview opened in a new tab.' : 'All forms preview opened.', 4000);
    } catch (error) {
      console.error('Unable to preview all fertilizer PDFs:', error);
      setPreviewError('PDF preview could not open. Please try downloading the PDF instead.');
    } finally {
      setBusyAction(null);
    }
  };

  const previewAllPdf = async () => {
    await completePreviewAllPdf();
  };

  const completeDownloadPdf = async (type = formType) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.mandal, // mandal field stores Division for ADA
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.placeOfCollectionMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusyAction('download');
    setPreviewError(null);
    try {
      const doc = await generateFertilizerStatutoryPdf(type, documentValues, watermarkEnabled);
      const fileName = getFertilizerPdfFileName(type, documentValues);
      const archiveResult = await downloadFertilizerDoc(doc, fileName, {
        type: 'fertilizer_statutory_form',
        commodity: 'fertilizer',
        formType: type,
        productName: resolveFertilizerTypeGrade(documentValues) || documentValues.nameGrade || '',
        firmName: documentValues.dealerName || '',
        firmAddress: documentValues.dealerAddress || documentValues.place || documentValues.premisesLocation || '',
        codeNo: documentValues.sampleCode || documentValues.codeNumber || documentValues.no || '',
        samplingDate: documentValues.samplingDate || documentValues.date || '',
        officerName: documentValues.officerName || '',
        payload: documentValues,
      }, false);
      const pdfBlob = doc.output('blob');
      showSuccess(
        `PDF Downloaded Successfully${archiveStatusNote(archiveResult)}`,
        fileName,
        8000,
        createOpenDownloadAction({ blob: pdfBlob, filename: fileName, mimeType: 'application/pdf' })
      );
    } catch (error) {
      console.error('Unable to download fertilizer PDF:', error);
      setPreviewError('PDF could not download. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const downloadPdf = async (type = formType) => {
    await completeDownloadPdf(type);
  };

  const completeDownloadAllPdf = async (queueNote?: string) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.mandal, // mandal field stores Division for ADA
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.placeOfCollectionMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    if (!validateAllFieldsFilled('downloading')) return;

    setBusyAction('downloadAll');
    setPreviewError(null);
    try {
      const doc = await generateAllFertilizerStatutoryPdf(documentValues, watermarkEnabled);
      const fileName = getAllFertilizerPdfFileName(documentValues);
      const archiveResult = await downloadFertilizerDoc(doc, fileName, {
        type: 'fertilizer_statutory_all_forms',
        commodity: 'fertilizer',
        productName: resolveFertilizerTypeGrade(documentValues) || documentValues.nameGrade || '',
        firmName: documentValues.dealerName || '',
        firmAddress: documentValues.dealerAddress || documentValues.place || documentValues.premisesLocation || '',
        codeNo: documentValues.sampleCode || documentValues.codeNumber || documentValues.no || '',
        samplingDate: documentValues.samplingDate || documentValues.date || '',
        officerName: documentValues.officerName || '',
        payload: documentValues,
      });
      const pdfBlob = doc.output('blob');
      showSuccess(
        `All Forms PDF Downloaded Successfully${archiveStatusNote(archiveResult)}`,
        queueNote ? `${fileName} • ${queueNote}` : fileName,
        8000,
        createOpenDownloadAction({ blob: pdfBlob, filename: fileName, mimeType: 'application/pdf' })
      );
    } catch (error) {
      console.error('Unable to download all fertilizer PDFs:', error);
      setPreviewError('All forms PDF could not download. Please try again.');
    } finally {
      setBusyAction(null);
    }
  };

  const downloadAllPdf = async () => {
    setShowDownloadAllDialog(true);
  };

  const handleDownloadAllConfirm = async () => {
    if (!validateAllFieldsFilled('downloading')) {
      setShowDownloadAllDialog(false);
      return;
    }

    setShowDownloadAllDialog(false);

    const finishDownloadAll = async (skipQueueUpsert = false, conflictNote?: string) => {
      let queueNote = conflictNote;
      if (addToCoveringLetterChecked && !skipQueueUpsert) {
        try {
          const sampleCode = values.sampleCode.trim();
          if (sampleCode) {
            const dealerName = (documentValues.dealerName || '').trim();
            const result = upsertCoveringLetterSample('fertilizer', {
              sampleCode,
              fertilizerName: resolveFertilizerTypeGrade(values).trim(),
              quantity: getDefaultQuantity(values),
              dateOfSampling: values.samplingDate.trim(),
              batchNo: (values.batchDetails || '').trim() || undefined,
              mandal: (isAssistantDirectorOfAgriculture(values.designation)
                ? effectiveLocationValue(values.placeOfCollectionMandal, values.manualPlaceOfCollection)
                : effectiveLocationValue(values.mandal, values.manualMandal)) || undefined,
              district: effectiveLocationValue(values.district, values.manualDistrict) || undefined,
              firmName: dealerName || undefined,
              firmAddress:
                (values.dealerAddress || values.place || values.premisesLocation || '').trim() || undefined,
              dealerManufacturerImporterName:
                (values.dealerManufacturerImporterName === 'Other'
                  ? values.manualDealerManufacturerImporterName
                  : values.dealerManufacturerImporterName || ''
                ).trim() || undefined,
            });
            queueNote =
              result === 'added'
                ? 'Added to Covering Letter Queue'
                : result === 'updated'
                  ? 'Updated in Covering Letter Queue'
                  : 'Already in Covering Letter Queue';
          }
        } catch (error) {
          console.error('Error adding to covering letter queue:', error);
        }
      }

      await completeDownloadAllPdf(queueNote);
    };

    // Warn when the same sample code is already queued for a different dealer —
    // continuing would overwrite that dealer's sample record.
    if (addToCoveringLetterChecked) {
      const sampleCode = values.sampleCode.trim();
      if (sampleCode) {
        const dealerKey = normalizeDealerKey(documentValues.dealerName);
        const conflict = findQueuedSampleCodeMatches('fertilizer', sampleCode)
          .find((match) => normalizeDealerKey(match.firmName) !== dealerKey);
        if (conflict) {
          setConfirmAction({
            title: 'Duplicate sample code?',
            message: `Code "${conflict.sampleCode}" already used for ${conflict.firmName || 'another dealer'}${conflict.dateOfSampling ? ` (${conflict.dateOfSampling})` : ''}. Forms will download without updating that sample.`,
            action: () => {
              void finishDownloadAll(true, 'Covering Letter queue unchanged');
            },
          });
          return;
        }
      }
    }

    await finishDownloadAll();
  };

  const resetSampleDetails = () => {
    setValues(prev => ({
      ...prev,
      no: '',
      sampleCode: '',
      samplingDate: '',
      fertilizerCategory: '',
      fertilizerTypeGrade: '',
      manualFertilizerTypeGrade: '',
      microNutrientTypeGrade: '',
      manualMicroNutrientTypeGrade: '',
      waterSolubleTypeGrade: '',
      manualWaterSolubleTypeGrade: '',
      dealerManufacturerImporterName: '',
      manualDealerManufacturerImporterName: '',
      batchDetails: '',
      stockReceiptDate: '',
      stockPosition: '',
      physicalCondition: '',
      bagSource: '',
    }));
    setSelectedDraftName('');
    setMessage('Sample details reset successfully.');
  };

  const resetDealerDetails = () => {
    setValues(prev => ({
      ...prev,
      dealerName: '',
      dealerAddress: '',
      authorizationNumber: '',
    }));
    setSelectedDraftName('');
    setMessage('Dealer details reset successfully.');
  };

  const resetCoveringLetterDetails = () => {
    setValues(prev => ({
      ...prev,
      financialYear: getDefaultCoveringLetterFinancialYear(),
      letterNumber: '',
      letterDate: localTodayDate(),
      authorityType: 'DAO',
      memoNumber: '',
      memoDate: '',
      division: '',
      customDivision: '',
      officerPhone: '',
    }));
    setSelectedDraftName('');
    setMessage('Covering letter details reset successfully.');
  };

  const resetComposition = () => {
    setValues(prev => ({
      ...prev,
      compositionDisplayFlags: '',
      composition: '',
      compositionN: '',
      compositionN_T: '',
      compositionP: '',
      compositionP_T: '',
      compositionP_WS: '',
      compositionP_available: '',
      compositionP_available_as_P2O5: '',
      compositionP_CS: '',
      compositionP2O5: '',
      compositionP2O5_T: '',
      compositionP2O5_WS: '',
      compositionP2O5_CS: '',
      compositionK: '',
      compositionK_T: '',
      compositionK2O: '',
      compositionK2O_T: '',
      compositionS: '',
      compositionCa: '',
      compositionMg: '',
      compositionMgO: '',
      compositionZn: '',
      compositionFe: '',
      compositionMn: '',
      compositionB: '',
      compositionCu: '',
      compositionZn_EDTA: '',
      compositionFe_EDTA: '',
      compositionMo: '',
      compositionCd: '',
      microZn: '',
      microCu: '',
      microS: '',
      microMn: '',
      microMg: '',
      microB: '',
      microFe: '',
      microMo: '',
      microZn_EDTA: '',
      microFe_EDTA: '',
      microMn_EDTA: '',
      microCd: '',
      microCl: '',
      microNi: '',
      microSi: '',
      microCo: '',
      microNutrientCheckboxes: '',
      waterSolubleCheckboxes: '',
    }));
    setSelectedDraftName('');
    setMessage('Composition details reset successfully.');
  };


  return (
    <>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction?.title ?? ''}
        message={confirmAction?.message}
        onConfirm={() => { const action = confirmAction?.action; setConfirmAction(null); action?.(); }}
        onCancel={() => setConfirmAction(null)}
      />
      <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4">
        <section className="flex h-full max-h-none w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 sm:h-auto sm:max-h-[94vh]">
          <header className="relative flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-emerald-800/30 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-900 px-4 py-4 text-white sm:px-6 sm:py-5">
            <div className="relative flex min-w-0 flex-1 items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs">
                <FlaskConical className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">Fertilizer Sampling</p>
                <h2 className="max-w-full whitespace-normal text-base font-bold leading-snug tracking-tight text-white sm:text-lg">Generate FORM J / FORM K / FORM P</h2>
              </div>
            </div>
            <div className="relative flex shrink-0 items-center gap-1.5">
              <button
              type="button"
              onClick={() => setShowInstructionModal(true)}
                className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-white/25"
                title="View Fertilizer Drawal Procedure"
              >
                <HelpCircle className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Procedure</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
                title="Close"
              >
                Close
              </button>
            </div>
          </header>

          <div ref={formScrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
            <div className="mb-2 rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-gradient-to-br from-emerald-50/80 dark:from-emerald-950/60 to-green-50/60 dark:to-green-950/50 p-3 shadow-sm backdrop-blur-sm">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-500/10">
                    <Save className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                  </div>
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Saved Drafts</p>
                </div>
                <SharedActionButton tone="secondary" size="sm" onClick={resetDraft} className="text-red-600 dark:text-red-300" title="Reset draft">
                  <RotateCcw key={resetSpinKey} className="h-3.5 w-3.5 reset-ccw-spin" aria-hidden="true" />
                  Reset
                </SharedActionButton>
              </div>
              {savedDrafts.length === 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">No saved drafts yet.</p>
                  <button
                    type="button"
                    onClick={saveDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-[#24A85C] px-3 py-1.5 text-[11px] font-black text-white shadow-sm transition hover:border-emerald-700 hover:bg-emerald-600"
                    title="Save draft"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Draft</span>
                  </button>
                </div>
              ) : (
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <select
                  value={selectedDraftName}
                  onChange={(event) => loadDraft(event.target.value)}
                  className={`rounded-lg border px-3 py-2 text-sm outline-none backdrop-blur-sm transition ${
                    selectedDraftName
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-700 focus:border-emerald-500 focus:bg-emerald-100 focus:ring-2 focus:ring-emerald-100/50 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 dark:focus:bg-emerald-900/50'
                      : 'border-emerald-200 bg-white/90 text-slate-900 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100/50 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200 dark:focus:bg-emerald-900/50'
                  }`}
                  title={selectedDraftName || 'Load saved draft...'}
                >
                  <option value="">Load saved draft...</option>
                  {savedDrafts.map((draft) => (
                    <option key={draft.name} value={draft.name} className={selectedDraftName.trim().toLowerCase() === draft.name.trim().toLowerCase() ? 'bg-emerald-50 text-emerald-700 font-bold dark:bg-emerald-900/50 dark:text-emerald-200' : ''}>
                      {draft.name}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={saveDraft}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-[#24A85C] px-3 py-2 text-xs font-black text-white shadow-sm transition hover:border-emerald-700 hover:bg-emerald-600"
                    title="Save draft"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    onClick={deleteDraft}
                    className="rounded-lg border border-red-200 dark:border-red-800/50 bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs font-black text-red-600 dark:text-red-300 hover:bg-red-50 hover:border-red-300 transition backdrop-blur-sm"
                  >
                    Delete
                  </button>
                </div>
              </div>
              )}
            </div>

            {previewError && (
              <div className="mb-2 rounded-lg border border-red-200 dark:border-red-800/50 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs font-bold text-red-700 dark:text-red-300">
                {previewError}
              </div>
            )}

            {message && (
              <div className="mb-2 rounded-lg border border-red-600 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-red-600 dark:text-red-300">
                {message}
              </div>
            )}

            <div className="grid gap-3 lg:grid-cols-2">
              {allFields.map((section) => {
                const colorMap: Record<string, 'emerald' | 'blue' | 'amber' | 'maroon' | 'slate' | 'purple'> = {
                  'INSPECTOR DETAILS': 'emerald',
                  'DEALER DETAILS': 'blue',
                  'SAMPLE DETAILS': 'amber',
                  'COMPOSITION': 'maroon',
                  'COVERING LETTER DETAILS': 'purple',
                };
                const color = colorMap[section.title] || 'slate';
                const getResetHandler = (title: string) => {
                  if (title === 'SAMPLE DETAILS') return resetSampleDetails;
                  if (title === 'DEALER DETAILS') return resetDealerDetails;
                  if (title === 'COMPOSITION') return resetComposition;
                  if (title === 'COVERING LETTER DETAILS') return resetCoveringLetterDetails;
                  return undefined;
                };
                const toggleSection = (title: string) => {
                  setCollapsedSections(prev => {
                    const newSet = new Set(prev);
                    if (newSet.has(title)) {
                      newSet.delete(title);
                    } else {
                      newSet.add(title);
                    }
                    return newSet;
                  });
                };
                return (
                  <div
                    key={section.title}
                  >
                  <FieldSection 
                    title={section.title} 
                    color={color} 
                    onReset={getResetHandler(section.title)}
                    isCollapsible={section.isCollapsible}
                    subtitle={section.subtitle}
                    isCollapsed={collapsedSections.has(section.title)}
                    onToggle={() => toggleSection(section.title)}
                  >
                    {section.title === 'DEALER DETAILS' && (
                      <DealerPartySelect
                        dealers={directoryDealers}
                        onPick={applyDealerPick}
                        label="Select dealer / party"
                        className="sm:col-span-2"
                      />
                    )}
                    {section.title === 'SAMPLE DETAILS' && (
                      <SampleTargetSelect
                        targets={sampleTargets}
                        onPick={(code) => setValues((current) => ({ ...current, sampleCode: code, codeNumber: code }))}
                        label="Select sample code"
                        className="sm:col-span-2"
                      />
                    )}
                    {(section.title === 'COMPOSITION'
                      ? (values.fertilizerCategory === 'Micro Nutrient Fertilizers'
                          ? (values.microNutrientTypeGrade && values.microNutrientTypeGrade !== 'Other'
                              ? reorderMicroNutrientFields(section.fields, values.microNutrientTypeGrade)
                              : reorderMicroNutrientCheckboxesToTop(section.fields))
                          : (values.fertilizerCategory === 'Water Soluble Fertilizers'
                              ? reorderCompositionFieldsBySelectionOrder(section.fields, values.waterSolubleCheckboxes, 'waterSolubleCheckboxes')
                              : values.fertilizerCategory === 'Macro Nutrient Fertilizers'
                                ? reorderCompositionFieldsBySelectionOrder(section.fields, values.compositionDisplayFlags)
                                : section.fields))
                      : section.fields
                    ).map((field: FieldConfig) => {
                      // Hide place of collection field unless designation is ADA
                      if (field.key === 'placeOfCollection' && values.designation !== 'Asst. Director of Agriculture') {
                        return null;
                      }
                      // Hide composition fields if their display flag is not selected (skip for water soluble which uses checkboxes)
                      if (field.displayFlag && values.fertilizerCategory !== 'Water Soluble Fertilizers') {
                        const selectedFlags = values.compositionDisplayFlags.split(',').map(f => f.trim());
                        if (!selectedFlags.includes(field.displayFlag)) {
                          return null;
                        }
                      }
                      // Hide manual district field unless district is "Others"
                      if (field.key === 'manualDistrict' && values.district !== 'Others') {
                        return null;
                      }
                      // Hide manual mandal field unless mandal is "Others"
                      if (field.key === 'manualMandal' && values.mandal !== 'Others') {
                        return null;
                      }
                      // Hide mandal dropdown and manual mandal when ADA is selected (ADA uses manual DIVISION entry only)
                      if ((field.key === 'mandal' || field.key === 'manualMandal') && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual division field unless ADA is selected and mandal is "Others"
                      if (field.key === 'manualDivision' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide covering letter division field for ADA designations (ADA uses manualDivision above)
                      if (field.key === 'division' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual division entry unless "Others" is selected
                      if (field.key === 'customDivision' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide office field unless Asst. Director of Agriculture (T) is selected
                      if (field.key === 'office' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide place of collection mandal field unless ADA is selected
                      if (field.key === 'placeOfCollectionMandal' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual place of collection field unless ADA is selected and placeOfCollectionMandal is "Others"
                      if (field.key === 'manualPlaceOfCollection' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide place of collection field when ADA is selected (use placeOfCollectionMandal instead)
                      if (field.key === 'placeOfCollection' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual qualification field unless qualification is "Others"
                      if (field.key === 'manualQualification' && values.qualification !== 'Others') {
                        return null;
                      }
                      // Hide manual fertilizer type/grade field unless fertilizerTypeGrade is "Other"
                      if (field.key === 'manualFertilizerTypeGrade' && values.fertilizerTypeGrade !== 'Other') {
                        return null;
                      }
                      // Hide manual micro nutrient type/grade field unless microNutrientTypeGrade is "Other"
                      if (field.key === 'manualMicroNutrientTypeGrade' && values.microNutrientTypeGrade !== 'Other') {
                        return null;
                      }
                      // Hide macro nutrient dropdown unless category is "Macro Nutrient Fertilizers"
                      if (field.key === 'fertilizerTypeGrade' && values.fertilizerCategory !== 'Macro Nutrient Fertilizers') {
                        return null;
                      }
                      // Hide micro nutrient dropdown unless category is "Micro Nutrient Fertilizers"
                      if (field.key === 'microNutrientTypeGrade' && values.fertilizerCategory !== 'Micro Nutrient Fertilizers') {
                        return null;
                      }
                      // Hide manual water soluble field unless waterSolubleTypeGrade is "Other"
                      if (field.key === 'manualWaterSolubleTypeGrade' && values.waterSolubleTypeGrade !== 'Other') {
                        return null;
                      }
                      // Hide manual dealer/manufacturer/importer field unless dealerManufacturerImporterName is "Other"
                      if (field.key === 'manualDealerManufacturerImporterName' && values.dealerManufacturerImporterName !== 'Other') {
                        return null;
                      }
                      // Hide water soluble dropdown unless category is "Water Soluble Fertilizers"
                      if (field.key === 'waterSolubleTypeGrade' && values.fertilizerCategory !== 'Water Soluble Fertilizers') {
                        return null;
                      }
                      // Hide regular composition fields when category is "Micro Nutrient Fertilizers"
                      if (values.fertilizerCategory === 'Micro Nutrient Fertilizers' && compositionFields.some(f => f.key === field.key)) {
                        return null;
                      }
                      // Hide micro nutrient composition fields unless category is "Micro Nutrient Fertilizers"
                      if (values.fertilizerCategory !== 'Micro Nutrient Fertilizers' && microNutrientCompositionFields.some(f => f.key === field.key)) {
                        return null;
                      }
                      // Show micro nutrient composition fields based on checked checkboxes
                      if (values.fertilizerCategory === 'Micro Nutrient Fertilizers' && microNutrientCompositionFields.some(f => f.key === field.key)) {
                        const checkedNutrients = values.microNutrientCheckboxes.split(',').map(n => n.trim()).filter(Boolean);
                        const fieldToCompositionKey: Record<string, string> = {
                          microZn: 'Zn',
                          microCu: 'Cu',
                          microS: 'S',
                          microMn: 'Mn',
                          microMg: 'Mg',
                          microB: 'B',
                          microFe: 'Fe',
                          microMo: 'Mo',
                          microZn_EDTA: 'Zn_EDTA',
                          microFe_EDTA: 'Fe_EDTA',
                          microMn_EDTA: 'Mn_EDTA',
                          microCd: 'Cd',
                          microCl: 'Cl',
                          microNi: 'Ni',
                          microSi: 'Si',
                          microCo: 'Co',
                        };
                        const compositionKey = fieldToCompositionKey[field.key];
                        // Only show field if it's checked
                        if (compositionKey && !checkedNutrients.includes(compositionKey)) {
                          return null;
                        }
                      }
                      // Hide composition display flags when category is "Micro Nutrient Fertilizers"
                      if (field.key === 'compositionDisplayFlags' && values.fertilizerCategory === 'Micro Nutrient Fertilizers') {
                        return null;
                      }
                      // Hide micro nutrient checkboxes unless category is "Micro Nutrient Fertilizers"
                      if (field.key === 'microNutrientCheckboxes' && values.fertilizerCategory !== 'Micro Nutrient Fertilizers') {
                        return null;
                      }
                      // Hide water soluble checkboxes unless category is "Water Soluble Fertilizers"
                      if (field.key === 'waterSolubleCheckboxes' && values.fertilizerCategory !== 'Water Soluble Fertilizers') {
                        return null;
                      }
                      // Show water soluble composition fields - all fields visible for manual selection
                      // Checkbox controls whether field is shown, but all checkboxes are available
                      if (values.fertilizerCategory === 'Water Soluble Fertilizers' && compositionFields.some(f => f.key === field.key)) {
                        const checkedNutrients = values.waterSolubleCheckboxes.split(',').map(n => n.trim()).filter(Boolean);
                        const fieldToCompositionKey: Record<string, string> = {
                          compositionN: 'N',
                          compositionN_T: 'N_T',
                          compositionN_NO3: 'N_NO3',
                          compositionN_NH4: 'N_NH4',
                          compositionN_NH2: 'N_NH2',
                          compositionN_Urea: 'N_Urea',
                          compositionNO3: 'NO3',
                          compositionNH4: 'NH4',
                          compositionNH2: 'NH2',
                          compositionP: 'P',
                          compositionP_T: 'P_T',
                          compositionP_WS: 'P_WS',
                          compositionP_available: 'P_available',
                          compositionP_available_as_P2O5: 'P_available_as_P2O5',
                          compositionP_CS: 'P_CS',
                          compositionP2O5: 'P2O5',
                          compositionP2O5_T: 'P2O5_T',
                          compositionP2O5_WS: 'P2O5_WS',
                          compositionP2O5_CS: 'P2O5_CS',
                          compositionK: 'K',
                          compositionK_T: 'K_T',
                          compositionK_WS: 'K_WS',
                          compositionK2O: 'K2O',
                          compositionK2O_T: 'K2O_T',
                          compositionS: 'S',
                          compositionCa: 'Ca',
                          compositionMg: 'Mg',
                          compositionMgO: 'MgO',
                          compositionFe: 'Fe',
                          compositionMn: 'Mn',
                          compositionB: 'B',
                          compositionCu: 'Cu',
                          compositionZn: 'Zn',
                          compositionZn_EDTA: 'Zn_EDTA',
                          compositionFe_EDTA: 'Fe_EDTA',
                          compositionMo: 'Mo',
                          compositionCd: 'Cd',
                        };
                        const compositionKey = fieldToCompositionKey[field.key];
                        // Show field if it's checked (allows manual selection of any nutrient)
                        if (compositionKey && !checkedNutrients.includes(compositionKey)) {
                          return null;
                        }
                      }
                      // Hide composition display flags when category is "Water Soluble Fertilizers"
                      if (field.key === 'compositionDisplayFlags' && values.fertilizerCategory === 'Water Soluble Fertilizers') {
                        return null;
                      }
                      // Dynamic label for Memo Number based on Authority Type
                      let fieldLabel = field.label;
                      if (field.key === 'memoNumber' && field.dynamicLabel) {
                        fieldLabel = values.authorityType === 'ADA' ? 'ADA MEMO NO.' : 'DAO MEMO NO.';
                      }
                      // Get mandal options based on selected district
                      let fieldOptions = field.options;
                      if (field.key === 'division') {
                        const divisions = values.district && values.district !== 'Others'
                          ? getDivisionsForDistrict(values.district)
                          : [];
                        fieldOptions = withOthersOption(divisions.map(d => ({ label: d, value: d })));
                      }
                      if (field.key === 'mandal' && values.district && values.district !== 'Others') {
                        // Never use division options for ADA - ADA should only use manual Division entry
                        fieldOptions = withOthersOption(getMandalsForDistrict(values.district).map(m => ({ label: m, value: m })));
                      }
                      // Get mandal options for place of collection based on selected district (MAO mapping) for ADA
                      if (field.key === 'placeOfCollectionMandal') {
                        if (values.district && values.district !== 'Others') {
                          fieldOptions = withOthersOption(placeOfCollectionMandals.map(m => ({ label: m, value: m })));
                        } else {
                          fieldOptions = [{ label: 'Others', value: 'Others' }];
                        }
                      }
                      return (
                        <PdfInput
                          key={field.key}
                          field={{...field, label: fieldLabel}}
                          value={values[field.key]}
                          onChange={(value) => setField(field.key, value)}
                          options={fieldOptions}
                          values={values}
                        />
                      );
                    })}
                  </FieldSection>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 rounded-xl border-2 border-green-200 dark:border-green-800/50 bg-gradient-to-br from-green-50/80 dark:from-green-950/80 to-emerald-50/80 dark:to-emerald-950/80 p-3 shadow-sm backdrop-blur-sm">
              <div className="flex items-center gap-2 mb-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-green-500/10">
                  <FileText className="h-3.5 w-3.5 text-green-600 dark:text-green-300" />
                </div>
                <p className="text-[11px] font-black uppercase tracking-widest text-green-700 dark:text-green-300">PDF Generation</p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                <FertilizerPdfAction label="Form J" busy={busyAction !== null} onPreview={() => previewPdf('J')} onDownload={() => downloadPdf('J')} />
                <FertilizerPdfAction label="Form K ADA" busy={busyAction !== null} onPreview={() => previewPdf('K_ADA')} onDownload={() => downloadPdf('K_ADA')} />
                <FertilizerPdfAction label="Form K JDA" busy={busyAction !== null} onPreview={() => previewPdf('K_JDA')} onDownload={() => downloadPdf('K_JDA')} />
                <FertilizerPdfAction label="Form P" busy={busyAction !== null} onPreview={() => previewPdf('P')} onDownload={() => downloadPdf('P')} />
                <FertilizerPdfAction label="All Forms" busy={busyAction !== null} onPreview={previewAllPdf} onDownload={downloadAllPdf} primary />
              </div>
              <div className="mt-3 flex flex-col gap-2.5 border-t border-green-200/80 pt-3 dark:border-green-800/60 lg:flex-row lg:items-center lg:justify-between">
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-4 text-amber-700 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-300 lg:flex-1">
                  Note: Samples are added to the Covering Letter queue only via <span className="font-black">Download All Forms → Download</span>. Preview and individual form downloads will not add them.
                </p>
                {showCoveringLetter && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCoveringLetterModal(true);
                    }}
                    className="group inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0f4c29] to-[#15803D] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-950/20 ring-1 ring-[#D89B18]/25 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:from-[#0b3d21] hover:to-[#166534] hover:shadow-lg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 lg:w-auto"
                  >
                    <FileText className="h-4 w-4 text-[#F5D27A]" />
                    <span className="whitespace-nowrap">Generate Covering Letter</span>
                  </button>
                )}
              </div>
            </div>

          </div>
        </section>
      </div>
      <FertilizerInstructionModal
        isOpen={showInstructionModal}
        onClose={() => setShowInstructionModal(false)}
      />
      {showDownloadAllDialog && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-white dark:bg-slate-900 p-6 shadow-2xl">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Download All Forms</h3>
            
            <label className="flex items-start gap-3 mb-6 cursor-pointer">
              <input
                type="checkbox"
                checked={addToCoveringLetterChecked}
                onChange={(e) => setAddToCoveringLetterChecked(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-gray-300 dark:border-slate-600 text-emerald-600 dark:text-emerald-300 focus:ring-emerald-500"
              />
              <span className="text-sm text-gray-700 dark:text-slate-200">Add sample details to Covering Letter</span>
            </label>
            <p className="mb-6 rounded-md border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] font-bold leading-4 text-amber-700 dark:text-amber-300">
              Note: The sample is added to the Covering Letter queue only when you click Download. Previewing or downloading individual forms will not add it.
            </p>
            
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleDownloadAllConfirm}
                className="flex-1 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 font-bold"
              >
                Download
              </button>
              <button
                type="button"
                onClick={() => setShowDownloadAllDialog(false)}
                className="px-4 py-2 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-gray-50 font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {showCoveringLetter && (
        <CoveringLetterModal
          isOpen={showCoveringLetterModal}
          onClose={() => setShowCoveringLetterModal(false)}
          officerDetails={{
            officerName: values.officerName || '',
            qualification: values.qualification || '',
            manualQualification: values.manualQualification || '',
            designation: values.designation || '',
            mandal: values.mandal || values.manualMandal || '',
            manualMandal: values.manualMandal || '',
            manualDivision: values.manualDivision || '',
            office: values.office || '',
            placeOfCollectionMandal: values.placeOfCollectionMandal || '',
            manualPlaceOfCollection: values.manualPlaceOfCollection || '',
            district: values.district || values.manualDistrict || '',
            manualDistrict: values.manualDistrict || '',
            pinCode: values.pinCode || '',
            phone: values.officerPhone || '',
          }}
          coveringLetterDetails={memoizedCoveringLetterDetails}
          onMetadataChange={(metadata) => {
            setValues(prev => ({
              ...prev,
              financialYear: metadata.year,
              letterNumber: metadata.letterNumber,
              letterDate: metadata.letterDate,
              authorityType: metadata.authorityType,
              memoNumber: metadata.daoMemoNumber,
              memoDate: metadata.daoMemoDate,
              division: prev.division === 'Others' ? 'Others' : metadata.division,
              customDivision: prev.division === 'Others' ? metadata.division : prev.customDivision,
              officerPhone: metadata.officePhone,
            }));
          }}
          dealerDetails={{
            dealerName: values.dealerName || '',
            dealerAddress: values.dealerAddress || '',
            authorizationNumber: values.authorizationNumber || '',
          }}
        />
      )}
      {pdfPreview && (
        <FilePreviewModal
          fileUrl={pdfPreview.url}
          fileName={pdfPreview.name}
          fileType="application/pdf"
          hideDownload
          onClose={closePdfPreview}
        />
      )}
    </>
  );
}

function loadFertilizerDrafts(key: string = DRAFTS_KEY): SavedFertilizerDraft[] {
  try {
    const raw = safeStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertFertilizerDraft(drafts: SavedFertilizerDraft[], draft: SavedFertilizerDraft) {
  // Use case-insensitive comparison to prevent duplicates
  return [draft, ...drafts.filter((item) => item.name.trim().toLowerCase() !== draft.name.trim().toLowerCase())].slice(0, 30);
}

function normalizeFertilizerValues(values: FertilizerPdfValues): FertilizerPdfValues {
  const normalized = { ...values };
  // Only parse dealerNameAddress if dealerName is empty (for new forms)
  // Don't override dealerName/dealerAddress from saved drafts
  if (!normalized.dealerName && !normalized.dealerAddress && normalized.dealerNameAddress) {
    const lines = normalized.dealerNameAddress
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    normalized.dealerName = lines[0] || '';
    normalized.dealerAddress = lines.slice(1).join('\n');
  }
  normalized.dealerNameAddress = buildDealerNameAddress(normalized);
  
  // Resolve fertilizer type/grade based on category and Other selection
  if (normalized.fertilizerCategory === 'Micro Nutrient Fertilizers') {
    if (normalized.microNutrientTypeGrade === 'Other') {
      normalized.fertilizerTypeGrade = normalized.manualMicroNutrientTypeGrade;
    } else {
      normalized.fertilizerTypeGrade = normalized.microNutrientTypeGrade;
    }
  } else if (normalized.fertilizerCategory === 'Water Soluble Fertilizers') {
    if (normalized.waterSolubleTypeGrade === 'Other') {
      normalized.fertilizerTypeGrade = normalized.manualWaterSolubleTypeGrade;
    } else {
      normalized.fertilizerTypeGrade = normalized.waterSolubleTypeGrade;
    }
  } else {
    if (normalized.fertilizerTypeGrade === 'Other') {
      normalized.fertilizerTypeGrade = normalized.manualFertilizerTypeGrade;
    }
  }
  
  // Resolve dealer/manufacturer/importer name based on Other selection
  if (normalized.dealerManufacturerImporterName === 'Other') {
    normalized.dealerManufacturerImporterName = normalized.manualDealerManufacturerImporterName;
  }
  
  // Rebuild inspector address with Mandal suffix
  const resolvedQualification = normalized.qualification === 'Others' ? normalized.manualQualification : normalized.qualification;
  const officerNameWithQualification = normalized.officerName && resolvedQualification
    ? `${normalized.officerName}, ${resolvedQualification}`
    : normalized.officerName;
  const resolvedMandal = normalized.mandal === 'Others' ? normalized.manualMandal : normalized.mandal;
  const resolvedDistrict = normalized.district === 'Others' ? normalized.manualDistrict : normalized.district;
  const isADA = isAssistantDirectorOfAgriculture(normalized.designation);
  const isADAT = isAssistantDirectorOfAgricultureT(normalized.designation);
  const resolvedLocation = isADAT ? (normalized.office || '').trim() : isADA ? normalized.manualDivision.trim() : resolvedMandal;
  const locationLabel = isADAT ? '' : isADA ? 'Division' : 'Mandal';
  const locationLine = [resolvedLocation, locationLabel].filter(Boolean).join(' ');
  const districtWithPinCode = normalized.pinCode ? `${resolvedDistrict} -${normalized.pinCode}` : resolvedDistrict;
  const inspectorDesignation = isADA ? `${statutoryDesignationDisplay(normalized.designation)} / Fertilizer Inspector` : 'Mandal Agriculture Officer / Fertilizer Inspector';
  const fromDesignation = isADA ? statutoryDesignationDisplay(normalized.designation) : 'Mandal Agriculture Officer';
  const inspectorAddress = [officerNameWithQualification, inspectorDesignation, locationLine, districtWithPinCode].filter(Boolean).join('\n');
  const fromAddress = [officerNameWithQualification, fromDesignation, locationLine, districtWithPinCode].filter(Boolean).join('\n');
  normalized.inspectorNameAddress = inspectorAddress;
  normalized.fromAddress = fromAddress;
  normalized.forwardReportAddress = inspectorAddress;
  
  // Ensure compositionDisplayFlags has default value if missing
  if (!normalized.compositionDisplayFlags) {
    normalized.compositionDisplayFlags = '';
  }
  // Ensure new fields have default values for backward compatibility
  if (!normalized.qualification) {
    normalized.qualification = '';
  }
  if (!normalized.manualQualification) {
    normalized.manualQualification = '';
  }
  if (!normalized.district) {
    normalized.district = '';
  }
  if (!normalized.placeOfCollection) {
    normalized.placeOfCollection = '';
  }
  if (!normalized.mandal) {
    normalized.mandal = '';
  }
  if (!normalized.manualDistrict) {
    normalized.manualDistrict = '';
  }
  if (!normalized.manualMandal) {
    normalized.manualMandal = '';
  }
  if (!normalized.manualFertilizerTypeGrade) {
    normalized.manualFertilizerTypeGrade = '';
  }
  if (!normalized.microNutrientCheckboxes) {
    normalized.microNutrientCheckboxes = '';
  }
  if (!normalized.waterSolubleCheckboxes) {
    normalized.waterSolubleCheckboxes = '';
  }
  if (!normalized.fertilizerCategory) {
    normalized.fertilizerCategory = '';
  }
  if (!normalized.microNutrientTypeGrade) {
    normalized.microNutrientTypeGrade = '';
  }
  if (!normalized.manualMicroNutrientTypeGrade) {
    normalized.manualMicroNutrientTypeGrade = '';
  }
  if (!normalized.waterSolubleTypeGrade) {
    normalized.waterSolubleTypeGrade = '';
  }
  if (!normalized.manualWaterSolubleTypeGrade) {
    normalized.manualWaterSolubleTypeGrade = '';
  }
  if (!normalized.manualDealerManufacturerImporterName) {
    normalized.manualDealerManufacturerImporterName = '';
  }
  if (!normalized.microZn) {
    normalized.microZn = '';
  }
  if (!normalized.microCu) {
    normalized.microCu = '';
  }
  if (!normalized.microS) {
    normalized.microS = '';
  }
  if (!normalized.microMn) {
    normalized.microMn = '';
  }
  if (!normalized.microMg) {
    normalized.microMg = '';
  }
  if (!normalized.microB) {
    normalized.microB = '';
  }
  if (!normalized.microFe) {
    normalized.microFe = '';
  }
  if (!normalized.microMo) {
    normalized.microMo = '';
  }
  if (!normalized.microZn_EDTA) {
    normalized.microZn_EDTA = '';
  }
  if (!normalized.microFe_EDTA) {
    normalized.microFe_EDTA = '';
  }
  if (!normalized.microCd) {
    normalized.microCd = '';
  }
  if (!normalized.microNutrientCheckboxes) {
    normalized.microNutrientCheckboxes = '';
  }
  return normalized;
}

function buildDealerNameAddress(values: FertilizerPdfValues) {
  const addressParts = [values.dealerName, values.dealerAddress]
    .map((part) => part.trim())
    .filter(Boolean);
  
  return addressParts.join('\n');
}

const SECTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'INSPECTOR DETAILS': UserCheck,
  'SAMPLE DETAILS': ClipboardList,
  'COMPOSITION': FlaskConical,
  'DEALER DETAILS': Store,
  'COVERING LETTER DETAILS': Mail,
};

const SECTION_ICON_CHIP: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300',
  maroon: 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300',
};

function FieldSection({ title, children, color = 'slate', onReset, isCollapsible = false, subtitle, isCollapsed, onToggle }: { title: string; children: React.ReactNode; color?: 'emerald' | 'blue' | 'amber' | 'maroon' | 'slate' | 'purple'; onReset?: () => void; isCollapsible?: boolean; subtitle?: string; isCollapsed?: boolean; onToggle?: () => void }) {
  const isCoveringLetter = title === 'COVERING LETTER DETAILS';
  const SectionIcon = SECTION_ICONS[title];
  
  const dividerStyles = {
    emerald: 'border-emerald-200 dark:border-emerald-800/60',
    blue: 'border-blue-200 dark:border-blue-800/60',
    amber: 'border-amber-200 dark:border-amber-800/60',
    maroon: 'border-red-700 dark:border-red-800/60',
    slate: 'border-slate-200 dark:border-slate-700',
    purple: 'border-purple-200 dark:border-purple-800/60',
  };

  const colorStyles = {
    emerald: 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/30',
    blue: 'border-blue-200 bg-blue-50/50 dark:border-blue-800/60 dark:bg-blue-950/30',
    amber: 'border-amber-200 bg-amber-50/50 dark:border-amber-800/60 dark:bg-amber-950/30',
    maroon: 'border-red-700 bg-red-50/50 dark:border-red-800/60 dark:bg-red-950/30',
    slate: 'border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/60',
    purple: 'border-purple-200 bg-purple-50/50 dark:border-purple-800/60 dark:bg-purple-950/30',
  };
  
  const headerColors = {
    emerald: 'text-emerald-700 dark:text-emerald-300',
    blue: 'text-blue-700 dark:text-blue-300',
    amber: 'text-amber-700 dark:text-amber-300',
    maroon: 'text-red-800 dark:text-red-300',
    slate: 'text-slate-700 dark:text-slate-300',
    purple: 'text-purple-700 dark:text-purple-300',
  };

  const iconButtonColors = {
    emerald: 'border-emerald-200 text-emerald-400 hover:bg-emerald-50 hover:text-emerald-600 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300',
    blue: 'border-blue-200 text-blue-400 hover:bg-blue-50 hover:text-blue-600 dark:border-blue-800 dark:text-blue-400 dark:hover:bg-blue-950/40 dark:hover:text-blue-300',
    amber: 'border-amber-200 text-amber-400 hover:bg-amber-50 hover:text-amber-600 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/40 dark:hover:text-amber-300',
    maroon: 'border-red-200 text-red-400 hover:bg-red-50 hover:text-red-600 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300',
    slate: 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
    purple: 'border-purple-200 text-purple-400 hover:bg-purple-50 hover:text-purple-600 dark:border-purple-800 dark:text-purple-400 dark:hover:bg-purple-950/40 dark:hover:text-purple-300',
  };
  
  const ChevronIcon = isCollapsed ? ChevronDown : ChevronUp;
  const sectionSubtitles: Record<string, string> = {
    'INSPECTOR DETAILS': 'Officer credentials & collection jurisdiction',
    'SAMPLE DETAILS': 'Form number, sample code & Batch details',
    'COMPOSITION': 'Declared nutrient percentages as per bag',
    'DEALER DETAILS': 'Dealer firm, address, license & stock details',
    'COVERING LETTER DETAILS': 'Memo reference, lab address & dispatch metadata',
  };
  const resolvedSubtitle = subtitle || sectionSubtitles[title];
  
  if (isCoveringLetter) {
    return (
      <div className={`rounded-lg border ${colorStyles[color]} bg-[#F5FAF6] border-l-4 border-l-[#2E7D32] p-3 shadow-sm dark:bg-emerald-950/30 dark:border-l-emerald-600`}>
        <div className={`flex items-center justify-between mb-2.5 pb-2 border-b ${dividerStyles[color]}`}>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              {isCollapsible && onToggle && (
                <button
                  type="button"
                  onClick={onToggle}
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${iconButtonColors[color]}`}
                  title={isCollapsed ? 'Expand' : 'Collapse'}
                >
                  <ChevronIcon className="h-3.5 w-3.5" />
                </button>
              )}
              {SectionIcon && (
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${SECTION_ICON_CHIP[color]}`}>
                  <SectionIcon className="h-3.5 w-3.5" />
                </span>
              )}
              <div>
                <h3 className={`text-sm font-extrabold uppercase tracking-wide ${headerColors[color]}`}>{title}</h3>
                {resolvedSubtitle && <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{resolvedSubtitle}</p>}
              </div>
            </div>
          </div>
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${iconButtonColors[color]}`}
              title={`Reset ${title}`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        {!isCollapsed && <div className="grid gap-2.5">{children}</div>}
      </div>
    );
  }
  
  return (
    <div className={`rounded-xl border ${colorStyles[color]} bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:bg-slate-900`}>
      <div className={`mb-3.5 flex items-center justify-between border-b pb-2.5 ${dividerStyles[color]}`}>
        <div className="flex-1">
          <div className="flex items-center gap-2.5">
            {isCollapsible && onToggle && (
              <button
                type="button"
                onClick={onToggle}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${iconButtonColors[color]}`}
                title={isCollapsed ? 'Expand' : 'Collapse'}
              >
                <ChevronIcon className="h-3.5 w-3.5" />
              </button>
            )}
            {SectionIcon && (
              <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${SECTION_ICON_CHIP[color]}`}>
                <SectionIcon className="h-3.5 w-3.5" />
              </span>
            )}
            <div>
              <h3 className={`text-sm font-extrabold uppercase tracking-wide ${headerColors[color]}`}>{title}</h3>
              {resolvedSubtitle && <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{resolvedSubtitle}</p>}
            </div>
          </div>
        </div>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${iconButtonColors[color]}`}
            title={`Reset ${title}`}
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {!isCollapsed && <div className="grid gap-2.5">{children}</div>}
    </div>
  );
}

function FertilizerPdfAction({
  label,
  onPreview,
  onDownload,
  busy,
  primary = false,
}: {
  label: string;
  onPreview: () => void;
  onDownload: () => void;
  busy: boolean;
  primary?: boolean;
}) {
  return (
    <div className={`rounded-lg border p-2 ${primary ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/30' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60'}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="truncate text-xs font-black text-slate-800 dark:text-slate-100">{label}</p>
        {primary && <span className="rounded bg-emerald-100 dark:bg-emerald-900/40 px-1.5 py-0.5 text-[11px] font-black uppercase text-emerald-800 dark:text-emerald-300">All</span>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={onPreview}
          disabled={busy}
          className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800/50 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-black text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 disabled:opacity-60"
        >
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button
          type="button"
          onClick={onDownload}
          disabled={busy}
          className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-black disabled:opacity-60 ${
            primary ? 'bg-[#24A85C] text-white hover:bg-emerald-600' : 'bg-slate-900 text-white hover:bg-slate-800'
          }`}
        >
          <FileText className="h-3.5 w-3.5" />
          Download
        </button>
      </div>
    </div>
  );
}

function PdfInput({
  field,
  value,
  onChange,
  options,
  values,
}: {
  field: FieldConfig;
  value: string;
  onChange: (value: string) => void;
  options?: { label: string; value: string }[];
  values: FertilizerPdfValues;
}) {
  const { isAdminUser, officerProfile } = useAuth();
  const commonClass =
    'w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20';

  const displayLabel = field.dynamicLabel && values?.designation === 'Asst. Director of Agriculture' && field.key === 'mandal'
    ? 'Division'
    : field.label;

  if (field.type === 'composition-checkboxes' || field.key === 'compositionDisplayFlags') {
    const selectedFlags = value.split(',').map(f => f.trim());
    
    const toggleFlag = (key: string) => {
      const newFlags = selectedFlags.includes(key)
        ? selectedFlags.filter(f => f !== key)
        : [...selectedFlags, key];
      onChange(newFlags.join(','));
    };

    return (
      <label data-field-key={field.key} className="sm:col-span-2">
        <span className="mb-2 block text-[11px] font-black tracking-wide text-emerald-700 dark:text-emerald-300">{field.label}</span>
        <div className="flex gap-2 overflow-x-auto pb-2">
          {compositionDisplayOptions.map((option) => (
            <label
              key={option.key}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <input
                type="checkbox"
                checked={selectedFlags.includes(option.key)}
                onChange={() => toggleFlag(option.key)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 dark:text-emerald-300 focus:ring-emerald-500"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </label>
    );
  }

  if (field.type === 'micro-nutrient-checkboxes' || field.key === 'microNutrientCheckboxes') {
    const selectedFlags = value.split(',').map(f => f.trim());
    
    const toggleFlag = (key: string) => {
      const newFlags = selectedFlags.includes(key)
        ? selectedFlags.filter(f => f !== key)
        : [...selectedFlags, key];
      onChange(newFlags.join(','));
    };

    return (
      <label data-field-key={field.key} className="sm:col-span-2">
        <span className="mb-2 block text-[11px] font-black tracking-wide text-emerald-700 dark:text-emerald-300">{field.label}</span>
        <div className="flex gap-2 overflow-x-auto whitespace-nowrap pb-2">
          {microNutrientCheckboxOptions.map((option) => (
            <label
              key={option.key}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <input
                type="checkbox"
                checked={selectedFlags.includes(option.key)}
                onChange={() => toggleFlag(option.key)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 dark:text-emerald-300 focus:ring-emerald-500"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </label>
    );
  }

  if (field.type === 'water-soluble-checkboxes' || field.key === 'waterSolubleCheckboxes') {
    const selectedFlags = value.split(',').map(f => f.trim());
    
    const toggleFlag = (key: string) => {
      const newFlags = selectedFlags.includes(key)
        ? selectedFlags.filter(f => f !== key)
        : [...selectedFlags, key];
      onChange(newFlags.join(','));
    };

    return (
      <label data-field-key={field.key} className="sm:col-span-2">
        <span className="mb-2 block text-[11px] font-black tracking-wide text-emerald-700 dark:text-emerald-300">{field.label}</span>
        <div className="flex gap-2 overflow-x-auto whitespace-nowrap pb-2">
          {waterSolubleCheckboxOptions.map((option) => (
            <label
              key={option.key}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <input
                type="checkbox"
                checked={selectedFlags.includes(option.key)}
                onChange={() => toggleFlag(option.key)}
                className="h-3.5 w-3.5 rounded border-slate-300 dark:border-slate-600 text-emerald-600 dark:text-emerald-300 focus:ring-emerald-500"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </label>
    );
  }

  // Handle mandal dropdown with "Others" option (only add if not already present)
  const selectOptions = field.key === 'mandal' && options && !options.some(opt => opt.value === 'Others')
    ? [...options, { label: 'Others', value: 'Others' }]
    : (options || field.options || []);

  // Check if composition field should be disabled based on checkbox state
  const isCompositionFieldDisabled = Boolean(field.displayFlag) && (() => {
    // Determine which checkbox string to check
    let checkboxString = '';
    if (values.fertilizerCategory === 'Micro Nutrient Fertilizers') {
      checkboxString = values.microNutrientCheckboxes;
    } else if (values.fertilizerCategory === 'Water Soluble Fertilizers') {
      checkboxString = values.waterSolubleCheckboxes;
    } else {
      checkboxString = values.compositionDisplayFlags;
    }
    
    const selectedFlags = checkboxString.split(',').map(f => f.trim());
    return !selectedFlags.includes(field.displayFlag ?? '');
  })();

  if (field.key === 'manualDivision') {
    return (
      <div data-field-key={field.key}>
        <div className={`mb-1 flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide text-slate-700 dark:text-slate-200 ${field.displayFlag || field.key.startsWith('micro') ? '' : 'uppercase'}`}>
          <span>{displayLabel}</span>
        </div>
        <DivisionPicker
          district={effectiveLocationValue(values?.district ?? '', values?.manualDistrict ?? '')}
          value={value}
          onChange={onChange}
          selectClassName={commonClass}
          inputClassName={commonClass}
        />
      </div>
    );
  }

  const inputElement = field.key === 'wholesalerSource' ? (
    <WholesalerSearchInput
      value={value}
      onChange={onChange}
      isAdmin={isAdminUser}
      officerDistrict={officerProfile?.district}
      placeholder={field.placeholder}
      className={commonClass}
      disabled={isCompositionFieldDisabled}
    />
  ) : field.type === 'textarea' ? (
    <textarea 
      value={value} 
      onChange={(event) => onChange(event.target.value)} 
      rows={2} 
      placeholder={field.placeholder} 
      className={commonClass}
      disabled={isCompositionFieldDisabled}
    />
  ) : field.type === 'select' ? (
    <select 
      value={value} 
      onChange={(event) => onChange(event.target.value)} 
      className={commonClass}
      disabled={isCompositionFieldDisabled}
    >
      <option value="">Select...</option>
      {selectOptions.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  ) : field.type === 'date' ? (
    <input type="date"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={field.placeholder}
        className={commonClass}
        disabled={isCompositionFieldDisabled}
      />
  ) : (
    <input
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={field.placeholder}
      className={commonClass}
      disabled={isCompositionFieldDisabled}
    />
  );

  return (
    <div data-field-key={field.key} data-validate-skip={field.key === 'composition' ? '' : undefined} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
      <div className={`mb-1 flex items-center justify-between gap-2 text-[11px] font-bold tracking-wide text-slate-700 dark:text-slate-200 ${field.displayFlag || field.key.startsWith('micro') ? '' : 'uppercase'}`}>
        <span>{displayLabel}</span>
        {field.type === 'date' && value ? (
          <DateClearButton onClick={() => onChange('')} />
        ) : null}
      </div>
      {field.key === 'dealerAddress' && (
        <span className="mb-1 block text-[11px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
          {(isAssistantDirectorOfAgriculture(values?.designation) ? effectiveLocationValue(values.placeOfCollectionMandal, values.manualPlaceOfCollection) : effectiveLocationValue(values?.mandal, values?.manualMandal)) || 'Mandal'} Mandal,<br />
          {effectiveLocationValue(values?.district, values?.manualDistrict) || 'District'} District. (auto-added)
        </span>
      )}
            {inputElement}
    </div>
  );
}

function archiveStatusNote(result?: { uploadStatus?: string } | null): string {
  if (!result) return '';
  return result.uploadStatus === 'saved_to_cloud'
    ? ' — saved to Records'
    : ' — saved locally, upload from Records';
}

async function downloadFertilizerDoc(
  doc: { output: (type: 'blob') => Blob },
  fileName: string,
  metadata?: Record<string, unknown>,
  shouldArchive = true
) {
  try {
    const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = blobUrl;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

    if (!shouldArchive) return undefined;

    // Auto-archive statutory fertilizer document
    return await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
      filename: fileName,
      documentCategory: 'sample',
      sourceModule: 'fertilizer_statutory',
      fileFormat: 'pdf',
      mimeType: 'application/pdf',
      metadata: {
        type: 'fertilizer_statutory_form',
        ...metadata,
      },
    });
  } catch (error) {
    console.error('PDF download failed:', error);
    // Fallback: try opening in new tab
    try {
      const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

      if (!shouldArchive) return undefined;

      // Auto-archive statutory fertilizer document
      return await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
        filename: fileName,
        documentCategory: 'sample',
        sourceModule: 'fertilizer_statutory',
        fileFormat: 'pdf',
        mimeType: 'application/pdf',
        metadata: {
          type: 'fertilizer_statutory_form',
          ...metadata,
        },
      });
    } catch (fallbackError) {
      console.error('Fallback also failed:', fallbackError);
      throw error;
    }
  }
}

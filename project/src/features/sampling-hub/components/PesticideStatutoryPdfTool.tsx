import { localTodayDate } from '../../../shared/utils/dateUtils';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bug, Calculator, Eye, FileText, HelpCircle, RotateCcw, Save, UserCheck, Store, Package, Factory } from 'lucide-react';
import { PesticideCoveringLetterModal } from './PesticideCoveringLetterModal';
import { PesticideInstructionModal } from './PesticideInstructionModal';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../../officers-toolkit/hooks/useOfficerJurisdictionAutofill';
import { getPincodeForMandal } from '../../../shared/data/telanganaMandalPincodes';
import {
  generateAllPesticideStatutoryPdf,
  generatePesticideStatutoryPdf,
  getAllPesticidePdfFileName,
  getPesticidePdfFileName,
  initialPesticidePdfValues,
  PesticidePdfValues,
  PesticideStatutoryFormType,
  isCombinationProduct,
  extractIngredientNames,
  buildActiveIngredientString,
  ActiveIngredient,
  calculateStockAfterSampling,
  getStockCalculationBreakdown,
} from '../lib/statutoryPesticidePdf';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { ActionButton as SharedActionButton } from '../../../shared/components/ui/DesignSystem';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { FilePreviewModal } from '../../../shared/components/ui/FilePreviewModal';
import {
  QUALIFICATION_OPTIONS,
  TELANGANA_DISTRICTS,
  DESIGNATION_OPTIONS,
  getMandalsForDistrict,
  getDivisionsForDistrict,
} from '../../../shared/data/telanganaDistrictMandalData';
import { effectiveLocationValue, isAssistantDirectorOfAgriculture, isAssistantDirectorOfAgricultureT, ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT, withOthersOption, getAssistantDirectorLocationError } from '../../../shared/data/assistantDirectorLocation';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { useAuth } from '../../../shared/context/AuthContext';
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import { findQueuedSampleCodeMatches, normalizeDealerKey, upsertCoveringLetterSample } from '../services/coveringLetterQueue';
import { getDefaultCoveringLetterFinancialYear } from '../hooks/useCoveringLetterMetadata';
import { evaluatePesticideDates, resolveFinancialYearFromDate } from '../lib/sampleDateValidation';
import { validateAllModuleFields } from '../lib/statutoryRequiredFields';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { useSampleTargets } from '../../../shared/hooks/useSampleTargets';
import { SampleTargetSelect } from './SampleTargetSelect';
import { TechnicalNameSearchInput } from './TechnicalNameSearchInput';
import { ManufacturerSearchInput } from './ManufacturerSearchInput';
import type { CibrcFormulation } from '../data/cibrcFormulationsData';
import type { OlmsManufacturer } from '../data/olmsManufacturersData';
import type { Dealer } from '../../../shared/types/database';
type FieldConfig = {
  key: keyof PesticidePdfValues;
  label: string;
  type?: 'text' | 'date' | 'textarea' | 'select';
  options?: { label: string; value: string }[];
  placeholder?: string;
  dynamicLabel?: boolean;
  condition?: (values: PesticidePdfValues) => boolean;
};

type SavedPesticideDraft = {
  name: string;
  values: PesticidePdfValues;
  updatedAt: string;
};

const STORAGE_KEY = 'tiryani-pesticide-forms-draft';
const DRAFTS_KEY = 'tiryani-pesticide-forms-named-drafts';
const PESTICIDE_COVERING_LETTER_DETAILS_KEY = 'tiryani-pesticide-covering-letter-details';


const packingOptions = [
  { label: 'Original sealed', value: 'Original sealed' },
  { label: 'Loose', value: 'Loose' },
  { label: 'Container sealed', value: 'Container sealed' },
];

const formulationTypeOptions = [
  { label: 'A', value: 'A' },
  { label: 'AE', value: 'AE' },
  { label: 'AF', value: 'AF' },
  { label: 'AI', value: 'AI' },
  { label: 'AS', value: 'AS' },
  { label: 'Aerosol', value: 'Aerosol' },
  { label: 'Anti Insect Enamel', value: 'Anti Insect Enamel' },
  { label: 'Aqueous', value: 'Aqueous' },
  { label: 'B', value: 'B' },
  { label: 'BB', value: 'BB' },
  { label: 'BR', value: 'BR' },
  { label: 'Bait', value: 'Bait' },
  { label: 'Block Bait', value: 'Block Bait' },
  { label: 'C', value: 'C' },
  { label: 'CB', value: 'CB' },
  { label: 'CG', value: 'CG' },
  { label: 'CL', value: 'CL' },
  { label: 'CM', value: 'CM' },
  { label: 'CS', value: 'CS' },
  { label: 'Chalk', value: 'Chalk' },
  { label: 'Coil', value: 'Coil' },
  { label: 'D', value: 'D' },
  { label: 'DC', value: 'DC' },
  { label: 'DF', value: 'DF' },
  { label: 'DP', value: 'DP' },
  { label: 'DS', value: 'DS' },
  { label: 'Dust', value: 'Dust' },
  { label: 'E', value: 'E' },
  { label: 'EC', value: 'EC' },
  { label: 'ES', value: 'ES' },
  { label: 'EU', value: 'EU' },
  { label: 'EW', value: 'EW' },
  { label: 'F', value: 'F' },
  { label: 'FF', value: 'FF' },
  { label: 'FL', value: 'FL' },
  { label: 'FS', value: 'FS' },
  { label: 'FU', value: 'FU' },
  { label: 'Flow', value: 'Flow' },
  { label: 'Flowable', value: 'Flowable' },
  { label: 'G', value: 'G' },
  { label: 'GL', value: 'GL' },
  { label: 'GR', value: 'GR' },
  { label: 'Gel', value: 'Gel' },
  { label: 'Gel Bait', value: 'Gel Bait' },
  { label: 'HN', value: 'HN' },
  { label: 'L', value: 'L' },
  { label: 'LC', value: 'LC' },
  { label: 'LF', value: 'LF' },
  { label: 'LLIN', value: 'LLIN' },
  { label: 'LS', value: 'LS' },
  { label: 'LV', value: 'LV' },
  { label: 'M', value: 'M' },
  { label: 'MC', value: 'MC' },
  { label: 'ME', value: 'ME' },
  { label: 'MTF', value: 'MTF' },
  { label: 'MUP', value: 'MUP' },
  { label: 'Mat', value: 'Mat' },
  { label: 'OD', value: 'OD' },
  { label: 'OL', value: 'OL' },
  { label: 'OP', value: 'OP' },
  { label: 'OS', value: 'OS' },
  { label: 'P', value: 'P' },
  { label: 'PA', value: 'PA' },
  { label: 'PGP', value: 'PGP' },
  { label: 'PGR', value: 'PGR' },
  { label: 'PS', value: 'PS' },
  { label: 'Paste', value: 'Paste' },
  { label: 'Powder', value: 'Powder' },
  { label: 'RB', value: 'RB' },
  { label: 'RB Gel', value: 'RB Gel' },
  { label: 'RTU', value: 'RTU' },
  { label: 'S', value: 'S' },
  { label: 'SC', value: 'SC' },
  { label: 'SD', value: 'SD' },
  { label: 'SE', value: 'SE' },
  { label: 'SG', value: 'SG' },
  { label: 'SL', value: 'SL' },
  { label: 'SP', value: 'SP' },
  { label: 'Smoke Generator', value: 'Smoke Generator' },
  { label: 'Spray', value: 'Spray' },
  { label: 'TB', value: 'TB' },
  { label: 'TC', value: 'TC' },
  { label: 'TK', value: 'TK' },
  { label: 'Tablet', value: 'Tablet' },
  { label: 'Termite Bait', value: 'Termite Bait' },
  { label: 'ULV', value: 'ULV' },
  { label: 'VP', value: 'VP' },
  { label: 'Vaporizer', value: 'Vaporizer' },
  { label: 'W', value: 'W' },
  { label: 'WDG', value: 'WDG' },
  { label: 'WG', value: 'WG' },
  { label: 'WP', value: 'WP' },
  { label: 'WS', value: 'WS' },
  { label: 'WSC', value: 'WSC' },
  { label: 'WSG', value: 'WSG' },
  { label: 'WSL', value: 'WSL' },
  { label: 'WSP', value: 'WSP' },
  { label: 'ZC', value: 'ZC' },
  { label: 'Others', value: 'Others' },
];

const KNOWN_FORMULATION_MAP = new Map(
  formulationTypeOptions
    .filter((opt) => opt.value !== 'Others')
    .map((opt) => [opt.value.toUpperCase(), opt.value])
);

const fieldSections: { title: string; fields: FieldConfig[] }[] = [
  {
    title: 'INSPECTOR DETAILS',
    fields: [
      { key: 'officerName', label: 'INSPECTOR NAME' },
      { key: 'qualification', label: 'QUALIFICATION', type: 'select', options: QUALIFICATION_OPTIONS },
      { key: 'manualQualification', label: 'ENTER QUALIFICATION', placeholder: 'Enter qualification' },
      { key: 'designation', label: 'DESIGNATION', type: 'select', options: DESIGNATION_OPTIONS },
      { key: 'office', label: 'OFFICE', placeholder: 'Enter Office', condition: (values) => isAssistantDirectorOfAgricultureT(values.designation) },
      { key: 'district', label: 'DISTRICT', type: 'select', options: withOthersOption(TELANGANA_DISTRICTS.map(d => ({ label: d, value: d }))) },
      { key: 'manualDistrict', label: 'ENTER DISTRICT NAME', placeholder: 'Enter district name' },
      { key: 'manualDivision', label: 'DIVISION', placeholder: 'Enter Division Name', condition: (values) => isAssistantDirectorOfAgriculture(values.designation) && !isAssistantDirectorOfAgricultureT(values.designation) },
      { key: 'division', label: 'DIVISION', type: 'select', options: [], condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'customDivision', label: 'ENTER DIVISION NAME', placeholder: 'Enter Division Name', condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) && values.division === 'Others' },
      { key: 'mandal', label: 'MANDAL', type: 'select', options: [], dynamicLabel: true, condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'manualMandal', label: 'ENTER MANDAL NAME', placeholder: 'Enter mandal name', condition: (values) => !isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'sampleDrawingMandal', label: 'PLACE OF COLLECTION (MANDAL)', type: 'select', options: [], condition: (values) => isAssistantDirectorOfAgriculture(values.designation) },
      { key: 'manualPlaceOfCollection', label: 'ENTER PLACE OF COLLECTION / MANDAL NAME', placeholder: 'Enter place of collection / mandal name', condition: (values) => isAssistantDirectorOfAgriculture(values.designation) && values.sampleDrawingMandal === 'Others' },
      { key: 'pincode', label: 'PIN CODE' },
      { key: 'sampleDrawnDate', label: 'DATE', type: 'date' },
      { key: 'officerEmail', label: 'EMAIL ID' },
    ],
  },
  {
    title: 'PRODUCT DETAILS',
    fields: [
      { key: 'tradeName', label: 'TRADE NAME', placeholder: 'Brand Name Eg: Coragen' },
      { key: 'technicalName', label: 'TECHNICAL NAME', placeholder: 'Eg: Chlorantraniliprole' },
      { key: 'activeIngredient', label: 'ACTIVE INGREDIENT %', placeholder: 'Eg: 18% w/w or w/v' },
      { key: 'formulationType', label: 'FORMULATION TYPE', type: 'select', options: formulationTypeOptions },
      { key: 'manualFormulationType', label: 'ENTER FORMULATION TYPE', placeholder: 'Enter formulation type' },
      { key: 'batchNumber', label: 'BATCH NUMBER', placeholder: 'Enter Batch No as Per Label' },
      { key: 'registrationNumber', label: 'REGISTRATION NUMBER', placeholder: 'CIR No' },
      { key: 'sampleSerialNumber', label: 'CODE NO. OF A.O./A.D.A./D.D.A', placeholder: 'Serial No of Sample' },
      { key: 'cdaCode', label: 'C & DA CODE', placeholder: 'Sticker No' },
      { key: 'packingCondition', label: 'PACKING CONDITION', type: 'select', options: packingOptions },
      { key: 'sampleQuantity', label: 'QUANTITY OF SAMPLE DRAWN', placeholder: 'Eg: 120 Grams * 3' },
      { key: 'stockRegisterFolio', label: 'STOCK REGISTER FOLIO / PAGE NO.' },
      { key: 'invoiceNumber', label: 'INVOICE NO' },
      { key: 'invoiceDate', label: 'INVOICE DATE', type: 'date' },
      { key: 'stockReceiptDate', label: 'STOCK RECEIPT DATE', type: 'date' },
      { key: 'stockPosition', label: 'STOCK POSITION OF BATCH', type: 'textarea', placeholder: 'Eg: 50 x (120 GMS) / 50 x (120 Ml)' },
      { key: 'stockAfterSampling', label: 'STOCK AFTER SAMPLING', placeholder: 'Auto-calculated. Edit if needed.' },
      { key: 'otherInformation', label: 'ANY OTHER RELEVANT INFORMATION', type: 'textarea' },
      { key: 'dispatchDate', label: 'DATE OF DISPATCH', type: 'date' },
      { key: 'ptlNameMode', label: 'NAME OF THE P.T.L.', type: 'select', options: [{ label: 'Pesticide Testing Laboratory & Coding Centre, SAMETI Complex, Old Malakpet, Hyderabad - 500036', value: 'default' }, { label: 'EMPTY', value: 'empty' }] },
    ],
  },
  {
    title: 'MANUFACTURER DETAILS',
    fields: [
      { key: 'manufacturedBy', label: 'MANUFACTURED BY', type: 'textarea' },
      { key: 'marketedBy', label: 'MARKETED BY', type: 'textarea' },
      { key: 'distributorName', label: 'DISTRIBUTOR NAME' },
      { key: 'manufacturingLicenseNumber', label: 'MANUFACTURING LICENSE NO.' },
      { key: 'manufactureDate', label: 'DATE OF MANUFACTURE', type: 'date' },
      { key: 'expiryDate', label: 'DATE OF EXPIRY', type: 'date' },
    ],
  },
  {
    title: 'DEALER DETAILS',
    fields: [
      { key: 'dealerName', label: 'DEALER / LICENSEE NAME', placeholder: 'Firm Name' },
      { key: 'dealerAddress', label: 'DEALER ADDRESS', type: 'textarea', placeholder: 'D.No, Road, Village' },
      { key: 'authorizationLicenseNumber', label: 'AUTHORIZATION/ LICENSE NO' },
      { key: 'licenseDate', label: 'LICENSE DATE', type: 'date' },
    ],
  },
];

export function PesticideStatutoryPdfTool({ onClose }: { onClose: () => void }) {
  const { user } = useAuth();
  const { dealers: directoryDealers } = useDealers('pesticide');
  const { targets: sampleTargets } = useSampleTargets('pesticide');

  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    setValues((current) => ({
      ...current,
      dealerName: dealer.dealer_name,
      dealerAddress: dealerAddressLine(dealer),
      authorizationLicenseNumber: dealer.license_number || current.authorizationLicenseNumber,
      licenseDate: dealer.issue_date || current.licenseDate,
    }));
  };

  const applyCibrcFormulationSelect = (item: CibrcFormulation) => {
    setValues((current) => {
      const next = { ...current, technicalName: item.technicalName };
      const isCombo = isCombinationProduct(item.technicalName);
      const techNames = extractIngredientNames(item.technicalName);
      const concParts = item.activeIngredient
        ? item.activeIngredient.split('+').map((part) => part.trim()).filter(Boolean)
        : [];

      if (isCombo && techNames.length > 0) {
        const newActiveIngredients: ActiveIngredient[] = techNames.map((name, index) => ({
          name: name.trim(),
          concentration: concParts[index] || '',
        }));
        next.activeIngredients = newActiveIngredients;
        next.activeIngredient = buildActiveIngredientString(newActiveIngredients);
      } else {
        const concentration = item.activeIngredient || '';
        next.activeIngredients = [{ name: '', concentration }];
        next.activeIngredient = concentration;
      }

      if (item.formulationType) {
        const matchedValue = KNOWN_FORMULATION_MAP.get(item.formulationType.trim().toUpperCase());
        if (matchedValue) {
          next.formulationType = matchedValue;
          next.manualFormulationType = '';
        } else {
          next.formulationType = 'Others';
          next.manualFormulationType = item.formulationType.trim();
        }
      }

      return next;
    });
  };

  const applyOlmsManufacturerSelect = (item: OlmsManufacturer) => {
    const addr = item.completeAddress.trim();
    const formatted =
      addr && !addr.toLowerCase().startsWith(item.manufacturerName.trim().toLowerCase())
        ? `${item.manufacturerName}, ${addr}`
        : addr || item.manufacturerName;

    setValues((current) => ({
      ...current,
      manufacturedBy: formatted,
      marketedBy: formatted,
      distributorName: formatted,
      manufacturingLicenseNumber: item.licenseId || current.manufacturingLicenseNumber,
    }));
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

  const [showInstructionModal, setShowInstructionModal] = useState(true);
  const [showCoveringLetterModal, setShowCoveringLetterModal] = useState(false);
  const [showStockCalcModal, setShowStockCalcModal] = useState(false);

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
        pinCode: 'pincode',
      }) as unknown as PesticidePdfValues
    );
  });
  const [values, setValues] = useState<PesticidePdfValues>(() => {
    try {
      const saved = safeStorage.getItem(STORAGE_KEY);
      const loaded = saved ? { ...initialPesticidePdfValues, ...JSON.parse(saved) } : { ...initialPesticidePdfValues };
      // Restore saved covering letter division so it shows in Inspector Details
      try {
        const savedCL = safeStorage.getItem(PESTICIDE_COVERING_LETTER_DETAILS_KEY);
        if (savedCL) {
          const parsedCL = JSON.parse(savedCL);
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
        }
      } catch {}
      return loaded;
    } catch {
      return initialPesticidePdfValues;
    }
  });
  const [coveringLetterDetails, setCoveringLetterDetails] = useState(() => {
    try {
      const saved = safeStorage.getItem(PESTICIDE_COVERING_LETTER_DETAILS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          financialYear: parsed.financialYear || parsed.year || getDefaultCoveringLetterFinancialYear(),
          letterNumber: parsed.letterNumber ?? '',
          letterDate: parsed.letterDate || localTodayDate(),
          authorityType: parsed.authorityType || 'DAO',
          memoNumber: parsed.memoNumber ?? parsed.daoMemoNumber ?? '',
          memoDate: parsed.memoDate ?? parsed.daoMemoDate ?? '',
          division: parsed.division ?? '',
          officerPhone: parsed.officerPhone ?? parsed.officePhone ?? '',
        };
      }
    } catch {}
    return {
      financialYear: getDefaultCoveringLetterFinancialYear(),
      letterNumber: '',
      letterDate: localTodayDate(),
      authorityType: 'DAO',
      memoNumber: '',
      memoDate: '',
      division: '',
      officerPhone: '',
    };
  });
  // Division is now captured in Inspector Details (values.division); keep it as
  // the source for the covering letter so PDF/Word output stays unchanged.
  const coveringLetterDetailsForModal = useMemo(
    () => ({ ...coveringLetterDetails, division: values.division === 'Others' ? values.customDivision : values.division }),
    [coveringLetterDetails, values.division, values.customDivision]
  );
  const [message, setMessage] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [pdfPreview, setPdfPreview] = useState<{ url: string; name: string } | null>(null);
  const closePdfPreview = () => {
    if (pdfPreview?.url.startsWith('blob:')) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  };
  const isSavingDraft = useRef(false);
  const formScrollRef = useRef<HTMLDivElement>(null);
  const [savedDrafts, setSavedDrafts] = useState<SavedPesticideDraft[]>(() => loadDrafts(draftsKey));

  useEffect(() => {
    setSavedDrafts(loadDrafts(draftsKey));
    setSelectedDraftName('');
  }, [draftsKey]);
  const [selectedDraftName, setSelectedDraftName] = useState('');
  const [busy, setBusy] = useState(false);
  const [showDownloadAllDialog, setShowDownloadAllDialog] = useState(false);
  const [addToCoveringLetterChecked, setAddToCoveringLetterChecked] = useState(true);
  const [sampleDrawingMandals, setSampleDrawingMandals] = useState<string[]>([]);
  const { toasts, removeToast, showSuccess, showInfo, showReset, showSaved, showDeleted, showLoaded } = useToast();
  const [confirmAction, setConfirmAction] = useState<{ title: string; message?: string; action: () => void } | null>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const sections = useMemo(() => fieldSections, []);
  const documentValues = useMemo(() => {
    if (!isAssistantDirectorOfAgriculture(values.designation)) return values;
    const district = effectiveLocationValue(values.district, values.manualDistrict);
    const division = values.manualDivision.trim();
    const placeOfCollection = effectiveLocationValue(values.sampleDrawingMandal, values.manualPlaceOfCollection);
    return { ...values, district, manualDistrict: '', division, manualDivision: division, sampleDrawingMandal: placeOfCollection, manualPlaceOfCollection: '', mandal: division, manualMandal: '', place: placeOfCollection || values.place, premisesLocation: placeOfCollection || values.premisesLocation };
  }, [values]);

  const validateAllFieldsFilled = (action: string) => {
    const empty = validateAllModuleFields(formScrollRef.current ?? document);
    if (!empty.length) return true;
    const names = empty.slice(0, 8).map((f) => f.label);
    setMessage(`Please fill all fields before ${action}. Empty: ${names.join(', ')}${empty.length > 8 ? ` and ${empty.length - 8} more` : ''}.`);
    return false;
  };

  // Fetch mandals for Place of Collection when ADA and district changes (for ADA, load based on District like MAO)
  useEffect(() => {
    if (isAssistantDirectorOfAgriculture(values.designation) && values.district && values.district !== 'Others') {
      const mandals = getMandalsForDistrict(values.district);
      setSampleDrawingMandals(mandals);
    } else {
      setSampleDrawingMandals([]);
    }
  }, [values.designation, values.district]);

  // Auto-calculate stock after sampling when stock position or sample quantity changes
  // Only auto-fill if the field is empty or was previously auto-calculated (not manually edited)
  useEffect(() => {
    const stockPosition = values.stockPosition?.trim() || '';
    const sampleQuantity = values.sampleQuantity?.trim() || '';
    const currentStockAfter = values.stockAfterSampling?.trim() || '';
    
    // Only auto-calculate if stock position and sample quantity are provided
    if (!stockPosition || !sampleQuantity) {
      // Clear auto-calculated value if inputs are cleared
      if (currentStockAfter && !values.stockAfterSamplingManuallyEdited) {
        setValues(prev => ({ ...prev, stockAfterSampling: '' }));
      }
      return;
    }
    
    // Calculate the stock after sampling
    const calculated = calculateStockAfterSampling(stockPosition, sampleQuantity);
    
    // Auto-fill only when the field has not been manually edited.
    // An emptied field counts as a manual override so it stays cleared
    // until stock position / sample quantity changes again.
    if (!values.stockAfterSamplingManuallyEdited) {
      setValues(prev => ({ ...prev, stockAfterSampling: calculated }));
    } else if (currentStockAfter === calculated.trim()) {
      // If user entered the same value as calculated, reset manual edit flag
      setValues(prev => ({ ...prev, stockAfterSamplingManuallyEdited: false }));
    }
  }, [values.stockPosition, values.sampleQuantity, values.stockAfterSamplingManuallyEdited, values.stockAfterSampling]);

  // Calculate stock breakdown for preview display
  const stockBreakdown = useMemo(() => {
    const stockPosition = values.stockPosition?.trim() || '';
    const sampleQuantity = values.sampleQuantity?.trim() || '';
    
    if (!stockPosition || !sampleQuantity) return null;
    
    return getStockCalculationBreakdown(stockPosition, sampleQuantity);
  }, [values.stockPosition, values.sampleQuantity]);

  const resetDealerDetails = () => {
    setValues(prev => ({
      ...prev,
      dealerName: '',
      dealerAddress: '',
      authorizationLicenseNumber: '',
      licenseDate: '',
    }));
    setSelectedDraftName('');
    showReset('Dealer Details Reset', 'Dealer details have been reset successfully.', 4000);
  };

  const resetProductDetails = () => {
    setValues(prev => ({
      ...prev,
      tradeName: '',
      technicalName: '',
      activeIngredient: '',
      activeIngredients: [],
      formulationType: '',
      manualFormulationType: '',
      batchNumber: '',
      registrationNumber: '',
      sampleSerialNumber: '',
      cdaCode: '',
      packingCondition: '',
      sampleQuantity: '',
      stockRegisterFolio: '',
      invoiceNumber: '',
      invoiceDate: '',
      stockReceiptDate: '',
      stockPosition: '',
      otherInformation: '',
      dispatchDate: '',
    }));
    setSelectedDraftName('');
    showReset('Product Details Reset', 'Product details have been reset successfully.', 4000);
  };

  const resetManufacturerDetails = () => {
    setValues(prev => ({
      ...prev,
      manufacturedBy: '',
      marketedBy: '',
      distributorName: '',
      manufacturingLicenseNumber: '',
      manufactureDate: '',
      expiryDate: '',
    }));
    setSelectedDraftName('');
    showReset('Manufacturer Details Reset', 'Manufacturer details have been reset successfully.', 4000);
  };

  useEffect(() => {
    safeStorage.setItem(STORAGE_KEY, JSON.stringify(values));
  }, [values]);

  const setField = (key: keyof PesticidePdfValues, value: string) => {
    setValues((current) => {
      const next = { ...current, [key]: value };
      if (key === 'place') {
        const isADA = isAssistantDirectorOfAgriculture(next.designation);
        const resolvedPlace = isADA
          ? next.sampleDrawingMandal
          : (next.mandal === 'Others' ? next.manualMandal : next.mandal);
        next.place = resolvedPlace || value;
        if (!current.premisesLocation || current.premisesLocation === current.place) {
          next.premisesLocation = next.place;
        }
      }
      if (key === 'district') {
        next.mandal = '';
        next.manualDistrict = '';
        next.manualMandal = '';
        next.division = '';
        next.customDivision = '';
        next.manualDivision = '';
        next.sampleDrawingMandal = '';
        next.manualPlaceOfCollection = '';
        next.place = '';
      }
      if (key === 'designation') {
        // Clear mandal/division fields when designation changes
        if (isAssistantDirectorOfAgriculture(value)) {
          next.mandal = '';
          next.manualMandal = '';
        } else {
          next.sampleDrawingMandal = '';
          next.manualPlaceOfCollection = '';
        }
        next.division = '';
        next.manualDivision = '';
        next.sampleDrawingMandal = '';
        next.manualPlaceOfCollection = '';
        next.office = '';
        // Prefill OFFICE for Asst. Director of Agriculture (T)
        if (isAssistantDirectorOfAgricultureT(value)) {
          next.office = ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT;
        }
      }
      // Track manual edit of stockAfterSampling field
      // Empty value = deliberate clear (manual override); same as calculated = back to auto
      if (key === 'stockAfterSampling') {
        const calculated = calculateStockAfterSampling(next.stockPosition, next.sampleQuantity);
        next.stockAfterSamplingManuallyEdited = value.trim() === ''
          ? true
          : value.trim() !== calculated.trim();
      }
      // Auto-calculate stockAfterSampling when stockPosition or sampleQuantity changes.
      // Resume auto-calculation if the field was cleared (empty manual override).
      if (key === 'stockPosition' || key === 'sampleQuantity') {
        const stockAfterEmpty = !(next.stockAfterSampling ?? '').trim();
        if (!next.stockAfterSamplingManuallyEdited || stockAfterEmpty) {
          const calculated = calculateStockAfterSampling(next.stockPosition, next.sampleQuantity);
          next.stockAfterSampling = calculated;
          next.stockAfterSamplingManuallyEdited = false;
        }
      }
      if (key === 'mandal') {
        next.manualMandal = '';
        const resolvedPlace = value === 'Others' ? next.manualMandal : value;
        next.place = resolvedPlace;
        const resolvedDist = next.district === 'Others' ? next.manualDistrict : next.district;
        const mappedPin = value !== 'Others' ? getPincodeForMandal(resolvedDist, value) : '';
        if (mappedPin) next.pincode = mappedPin;
      }
      if (key === 'division') {
        next.manualDivision = '';
        next.customDivision = '';
        next.sampleDrawingMandal = '';
        next.manualPlaceOfCollection = '';
      }
      if (key === 'manualDivision') {
        // Auto-populate place with manual division if sampleDrawingMandal is not set yet
        if (value && !next.sampleDrawingMandal) {
          next.place = value;
        }
      }
      if (key === 'sampleDrawingMandal') {
        next.manualPlaceOfCollection = '';
        next.place = value;
        next.premisesLocation = value;
      }
      if (key === 'manualPlaceOfCollection') {
        next.place = value;
        next.premisesLocation = value;
      }
      if (key === 'manualMandal') {
        next.place = value;
        const resolvedDist = next.district === 'Others' ? next.manualDistrict : next.district;
        const mappedPin = getPincodeForMandal(resolvedDist, value);
        if (mappedPin) next.pincode = mappedPin;
      }
      if (key === 'qualification') {
        next.manualQualification = '';
      }
      if (key === 'formulationType') {
        next.manualFormulationType = '';
      }
      if (key === 'technicalName') {
        // Auto-detect combination and update activeIngredients array
        const isCombo = isCombinationProduct(value);
        const ingredientNames = extractIngredientNames(value);

        if (!value.trim()) {
          // Clear technical name - also clear active ingredient concentrations and legacy field
          next.activeIngredients = [{
            name: '',
            concentration: ''
          }];
          next.activeIngredient = '';
        } else if (isCombo && ingredientNames.length > 0) {
          // Create active ingredient entries for each detected ingredient
          // Preserve existing concentrations if the number of ingredients matches
          const existingConcentrations = current.activeIngredients || [];
          const newActiveIngredients: ActiveIngredient[] = ingredientNames.map((name, index) => ({
            name: name.trim(),
            concentration: existingConcentrations[index]?.concentration || ''
          }));
          next.activeIngredients = newActiveIngredients;
          next.activeIngredient = buildActiveIngredientString(newActiveIngredients);
        } else {
          // Single ingredient - reset to single entry
          const existingConcentration = current.activeIngredients?.[0]?.concentration || '';
          next.activeIngredients = [{
            name: '',
            concentration: existingConcentration
          }];
          next.activeIngredient = existingConcentration;
        }
      }
      if (key === 'activeIngredient') {
        // Update the legacy field for backward compatibility
        // Also update the first active ingredient concentration
        if (next.activeIngredients && next.activeIngredients.length > 0) {
          next.activeIngredients[0].concentration = value;
        } else {
          next.activeIngredients = [{ name: '', concentration: value }];
        }
      }
      if (key === 'manufacturedBy') {
        // Auto-populate DISTRIBUTOR NAME and MARKETED BY with MANUFACTURED BY value
        next.distributorName = value;
        next.marketedBy = value;
      }
      if (key === 'invoiceDate') {
        // Auto-populate stockReceiptDate from invoiceDate
        next.stockReceiptDate = value;
      }
      if (key === 'sampleDrawnDate') {
        const date = new Date(`${value}T00:00:00`);
        if (!Number.isNaN(date.getTime())) {
          next.sampleDrawnDay = String(date.getDate()).padStart(2, '0');
          next.sampleDrawnMonth = date.toLocaleString('en-IN', { month: 'long' });
          next.sampleDrawnYear = String(date.getFullYear()).slice(-2);
        }
        const nextFy = resolveFinancialYearFromDate(value);
        if (nextFy) {
          next.financialYear = nextFy;
        }
      }
      return next;
    });
    setMessage(null);
    setPreviewError(null);
  };

  const saveDraft = () => {
    // Prevent race conditions from rapid clicks
    if (isSavingDraft.current) {
      return;
    }
    
    // Use the sample code (C & DA CODE, falling back to serial number) as the draft identifier
    const name = (values.cdaCode || values.sampleSerialNumber || '').trim();

    if (!name) {
      showInfo('Please enter the sample code', 'C & DA CODE (or sample serial number) is required to save draft.', 4000);
      return;
    }
    
    isSavingDraft.current = true;
    try {
      // Exclude covering letter fields from draft - they are independently persisted
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone, ...draftValues } = values as any;
      const nextDrafts = upsertDraft(savedDrafts, { name, values: draftValues, updatedAt: String(Date.now()) });
      safeStorage.setItem(DRAFTS_KEY, JSON.stringify(nextDrafts));
      setSavedDrafts(nextDrafts);
      showSaved('Draft Saved Successfully', `Draft saved as ${name}`, 4000);
    } finally {
      isSavingDraft.current = false;
    }
  };

  const resetDraft = () => {
    setConfirmAction({
      title: 'Reset pesticide form draft?',
      message: 'All entered data will be cleared.',
      action: () => {
        setValues(initialPesticidePdfValues);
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
    const loadedValues = { 
      ...initialPesticidePdfValues, 
      ...draft.values,
      // Restore covering letter details
      financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone 
    };
    
    // Reconstruct activeIngredients array based on technical name for combination products
    const isCombo = isCombinationProduct(loadedValues.technicalName);
    if (isCombo) {
      const ingredientNames = extractIngredientNames(loadedValues.technicalName);
      if (ingredientNames.length > 0) {
        // Preserve existing concentrations if available
        const existingConcentrations = loadedValues.activeIngredients || [];
        loadedValues.activeIngredients = ingredientNames.map((name, index) => ({
          name: name.trim(),
          concentration: existingConcentrations[index]?.concentration || ''
        }));
        loadedValues.activeIngredient = buildActiveIngredientString(loadedValues.activeIngredients);
      }
    } else if (!loadedValues.activeIngredients || loadedValues.activeIngredients.length === 0) {
      // Ensure single ingredient has at least one entry
      loadedValues.activeIngredients = [{
        name: '',
        concentration: loadedValues.activeIngredient || ''
      }];
    }
    
    setValues(loadedValues);
    setSelectedDraftName(draft.name);
    setPreviewError(null);
    showLoaded('Draft Loaded Successfully', 'Your saved draft has been loaded successfully.', 4000);
  };

  const deleteDraft = () => {
    const name = values.officerName.trim();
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
        safeStorage.setItem(DRAFTS_KEY, JSON.stringify(nextDrafts));
        setSavedDrafts(nextDrafts);
        // Clear auto-save storage to prevent the deleted draft from reappearing
        safeStorage.removeItem(STORAGE_KEY);
        // Reset ALL draft-owned state to initial values (excluding covering letter details)
        setValues(initialPesticidePdfValues);
        setSelectedDraftName('');
        showDeleted('Draft Deleted Successfully', 'The saved draft has been deleted permanently.', 4000);
      },
    });
  };

  const completePreview = async (formType: PesticideStatutoryFormType) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.division,
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.sampleDrawingMandal,
      placeOfCollectionMandal: values.sampleDrawingMandal,
      sampleDrawingMandal: values.sampleDrawingMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusy(true);
    const mobileTab = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? window.open('', '_blank') : null;
    try {
      const doc = await generatePesticideStatutoryPdf(formType, documentValues, watermarkEnabled);
      const fileName = getPesticidePdfFileName(formType, documentValues);
      const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      if (mobileTab) {
        mobileTab.opener = null;
        mobileTab.location.href = blobUrl;
      } else {
        setPdfPreview({ url: blobUrl, name: fileName });
      }
      showInfo('Preview Opened', mobileTab ? 'PDF preview opened in a new tab.' : 'PDF preview opened.', 4000);
    } catch (error) {
      console.error('Unable to preview pesticide PDF:', error);
      setPreviewError('PDF preview could not open. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const preview = async (formType: PesticideStatutoryFormType) => {
    await completePreview(formType);
  };

  const completeDownload = async (formType: PesticideStatutoryFormType) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.division,
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.sampleDrawingMandal,
      placeOfCollectionMandal: values.sampleDrawingMandal,
      sampleDrawingMandal: values.sampleDrawingMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusy(true);
    try {
      const doc = await generatePesticideStatutoryPdf(formType, documentValues, watermarkEnabled);
      const fileName = getPesticidePdfFileName(formType, documentValues);
      const archiveResult = await downloadDoc(doc, fileName, {
        type: 'pesticide_statutory_form',
        commodity: 'pesticide',
        formType,
        productName: documentValues.insecticideCommonName || documentValues.tradeName || '',
        firmName: documentValues.dealerName || '',
        firmAddress: documentValues.dealerAddress || documentValues.place || '',
        codeNo: documentValues.cdaCode || documentValues.sampleSerialNumber || '',
        samplingDate: documentValues.sampleDrawnDate || documentValues.date || '',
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
      console.error('Unable to download pesticide PDF:', error);
      setPreviewError('PDF could not download. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const download = async (formType: PesticideStatutoryFormType) => {
    await completeDownload(formType);
  };

  const completePreviewAll = async () => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.division,
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.sampleDrawingMandal,
      placeOfCollectionMandal: values.sampleDrawingMandal,
      sampleDrawingMandal: values.sampleDrawingMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    setBusy(true);
    const mobileTab = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? window.open('', '_blank') : null;
    try {
      const doc = await generateAllPesticideStatutoryPdf(values, watermarkEnabled);
      const fileName = getAllPesticidePdfFileName(values);
      const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      if (mobileTab) {
        mobileTab.opener = null;
        mobileTab.location.href = blobUrl;
      } else {
        setPdfPreview({ url: blobUrl, name: fileName });
      }
      showInfo('All Forms Previewed', mobileTab ? 'All pesticide forms preview opened in a new tab.' : 'All pesticide forms preview opened.', 4000);
    } catch (error) {
      console.error('Unable to preview all pesticide PDFs:', error);
      setPreviewError('Preview All could not open. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const previewAll = async () => {
    await completePreviewAll();
  };

  const completeDownloadAll = async (queueNote?: string) => {
    // Validation for Assistant Director of Agriculture custom location fields
    const locationError = getAssistantDirectorLocationError({
      designation: values.designation,
      district: values.district,
      manualDistrict: values.manualDistrict,
      division: values.division,
      manualDivision: values.manualDivision,
      office: values.office,
      placeOfCollection: values.sampleDrawingMandal,
      placeOfCollectionMandal: values.sampleDrawingMandal,
      sampleDrawingMandal: values.sampleDrawingMandal,
      manualPlaceOfCollection: values.manualPlaceOfCollection,
      mandal: values.mandal,
      manualMandal: values.manualMandal,
    });
    if (locationError) {
      setMessage(locationError);
      return;
    }

    if (!validateAllFieldsFilled('downloading')) return;

    setBusy(true);
    try {
      const doc = await generateAllPesticideStatutoryPdf(values, watermarkEnabled);
      const fileName = getAllPesticidePdfFileName(values);
      const archiveResult = await downloadDoc(doc, fileName, {
        type: 'pesticide_statutory_all_forms',
        commodity: 'pesticide',
        productName: values.insecticideCommonName || values.tradeName || '',
        firmName: values.dealerName || '',
        firmAddress: values.dealerAddress || values.place || '',
        codeNo: values.cdaCode || values.sampleSerialNumber || '',
        samplingDate: values.sampleDrawnDate || values.date || '',
        officerName: values.officerName || '',
        payload: values,
      });
      const pdfBlob = doc.output('blob');
      showSuccess(
        `All Forms PDF Downloaded Successfully${archiveStatusNote(archiveResult)}`,
        queueNote ? `${fileName} • ${queueNote}` : fileName,
        8000,
        createOpenDownloadAction({ blob: pdfBlob, filename: fileName, mimeType: 'application/pdf' })
      );
    } catch (error) {
      console.error('Unable to download all pesticide PDFs:', error);
      setPreviewError('All forms PDF could not download. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const downloadAll = async () => {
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
          const sampleCode = values.cdaCode.trim();
          if (sampleCode) {
            const result = upsertCoveringLetterSample('pesticide', {
              sampleCode,
              tradeName: values.tradeName || '',
              technicalName: values.technicalName || '',
              activeIngredient: values.activeIngredient || '',
              formulationType: values.formulationType === 'Others' ? values.manualFormulationType : values.formulationType || '',
              dateOfSampling: values.sampleDrawnDate.trim(),
              batchNo: (values.batchNumber || '').trim() || undefined,
              mandal: (isAssistantDirectorOfAgriculture(values.designation)
                ? effectiveLocationValue(values.sampleDrawingMandal, values.manualPlaceOfCollection)
                : effectiveLocationValue(values.mandal, values.manualMandal)) || undefined,
              district: effectiveLocationValue(values.district, values.manualDistrict) || undefined,
              firmName: (values.dealerName || '').trim() || undefined,
              firmAddress: (values.dealerAddress || values.place || '').trim() || undefined,
              manufacturedBy: (values.manufacturedBy || '').trim() || undefined,
              manufactureDate: (values.manufactureDate || '').trim() || undefined,
              expiryDate: (values.expiryDate || '').trim() || undefined,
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

      await completeDownloadAll(queueNote);
    };

    // Warn when the same sample code is already queued for a different dealer —
    // continuing would overwrite that dealer's sample record.
    if (addToCoveringLetterChecked) {
      const sampleCode = values.cdaCode.trim();
      if (sampleCode) {
        const dealerKey = normalizeDealerKey(values.dealerName);
        const conflict = findQueuedSampleCodeMatches('pesticide', sampleCode)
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
              <Bug className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-extrabold uppercase tracking-widest text-amber-300">Pesticide Sampling</p>
              <h2 className="max-w-full whitespace-normal text-base font-bold leading-snug tracking-tight text-white sm:text-lg">Generate FORM V(C) / V(D) / V(E) & Docket Sheet</h2>
            </div>
          </div>
          <div className="relative flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowInstructionModal(true)}
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-lg border border-white/25 bg-white/15 px-2.5 py-1.5 text-xs font-bold text-white shadow-sm transition hover:bg-white/25"
              title="View Insecticide Sample Drawal Procedure"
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
          <div className="mb-2 rounded-xl border border-emerald-200/70 bg-gradient-to-br from-emerald-50/80 to-green-50/60 p-3 shadow-sm backdrop-blur-sm dark:border-emerald-800/50 dark:from-emerald-950/60 dark:to-green-950/50">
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
                    ? 'border-emerald-400 bg-emerald-50 text-emerald-800 focus:border-emerald-500 focus:bg-emerald-100 focus:ring-2 focus:ring-emerald-100/50 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 dark:focus:bg-emerald-900/50'
                    : 'border-emerald-200 bg-white/90 text-slate-900 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100/50 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-200 dark:focus:bg-emerald-900/50'
                }`}
                title={selectedDraftName || 'Load saved draft...'}
              >
                <option value="">Load saved draft...</option>
                {savedDrafts.map((draft) => <option key={draft.name} value={draft.name} className={selectedDraftName.trim().toLowerCase() === draft.name.trim().toLowerCase() ? 'bg-emerald-50 text-emerald-800 font-bold dark:bg-emerald-900/50 dark:text-emerald-200' : ''}>{draft.name}</option>)}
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
                <button type="button" onClick={deleteDraft} className="rounded-lg border border-red-200 bg-white/90 px-3 py-2 text-xs font-black text-red-600 hover:bg-red-50 hover:border-red-300 transition backdrop-blur-sm dark:border-red-800 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-900/50 dark:hover:border-red-700">Delete</button>
              </div>
            </div>
            )}
          </div>

          {previewError && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">{previewError}</div>}
          {message && <div className="mb-2 rounded-lg border border-red-600 bg-white px-3 py-2 text-xs font-bold text-red-600 dark:border-red-800 dark:bg-slate-900 dark:text-red-300">{message}</div>}

          <div className="grid gap-4">
            {sections.map((section) => {
              const colorMap: Record<string, 'emerald' | 'blue' | 'amber' | 'slate' | 'purple'> = {
                'INSPECTOR DETAILS': 'emerald',
                'DEALER DETAILS': 'amber',
                'PRODUCT DETAILS': 'purple',
                'MANUFACTURER DETAILS': 'blue',
              };
              const color = colorMap[section.title] || 'slate';
              
              const getResetHandler = (title: string) => {
                if (title === 'DEALER DETAILS') return resetDealerDetails;
                if (title === 'PRODUCT DETAILS') return resetProductDetails;
                if (title === 'MANUFACTURER DETAILS') return resetManufacturerDetails;
                return undefined;
              };
              
              return (
                <div
                  key={section.title}
                >
                  <FieldSection title={section.title} color={color} onReset={getResetHandler(section.title)}>
                    {section.title === 'DEALER DETAILS' && (
                      <DealerPartySelect
                        dealers={directoryDealers}
                        onPick={applyDealerPick}
                        label="Select dealer / party"
                      />
                    )}
                    {section.title === 'PRODUCT DETAILS' && (
                      <SampleTargetSelect
                        targets={sampleTargets}
                        onPick={(code) => setValues((current) => ({ ...current, cdaCode: code }))}
                        label="Select C & DA code"
                      />
                    )}
                    {section.fields.map((field) => {
                      // Hide manual district field unless district is "Others"
                      if (field.key === 'manualDistrict' && values.district !== 'Others') {
                        return null;
                      }
                      // Hide manual mandal field unless mandal is "Others"
                      if (field.key === 'manualMandal' && values.mandal !== 'Others') {
                        return null;
                      }
                      // Hide manual qualification field unless qualification is "Others"
                      if (field.key === 'manualQualification' && values.qualification !== 'Others') {
                        return null;
                      }
                      // Hide manual formulation type field unless formulationType is "Others"
                      if (field.key === 'manualFormulationType' && values.formulationType !== 'Others') {
                        return null;
                      }
                      // Hide sample drawing mandal field unless designation is "Asst. Director of Agriculture"
                      if (field.key === 'sampleDrawingMandal' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide division field unless designation is "Asst. Director of Agriculture"
                      if (field.key === 'division' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual division field unless designation is "Asst. Director of Agriculture"
                      if (field.key === 'manualDivision' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual division entry unless "Others" is selected
                      if (field.key === 'customDivision' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide office field unless designation is "Asst. Director of Agriculture (T)"
                      if (field.key === 'office' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide mandal field when designation is "Asst. Director of Agriculture"
                      if (field.key === 'mandal' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual mandal when designation is "Asst. Director of Agriculture"
                      if (field.key === 'manualMandal' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual place of collection field unless ADA is selected and sampleDrawingMandal is "Others"
                      if (field.key === 'manualPlaceOfCollection' && field.condition && !field.condition(values)) {
                        return null;
                      }
                      // Hide manual district field unless district is "Others"
                      if (field.key === 'manualDistrict' && values.district !== 'Others') {
                        return null;
                      }
                      // Get mandal options based on selected district
                      let fieldOptions = field.options;
                      if (field.key === 'division') {
                        const divisions = values.district && values.district !== 'Others'
                          ? getDivisionsForDistrict(values.district)
                          : [];
                        fieldOptions = withOthersOption(divisions.map(d => ({ label: d, value: d })));
                      }
                      if (field.key === 'mandal') {
                        if (values.district && values.district !== 'Others') {
                          fieldOptions = withOthersOption(getMandalsForDistrict(values.district).map(m => ({ label: m, value: m })));
                        } else {
                          fieldOptions = withOthersOption(field.options || []);
                        }
                      }
                      if (field.key === 'district') {
                        fieldOptions = withOthersOption(field.options || []);
                      }
                      // Place of Collection (MANDAL) for ADA - loaded from district based MAO mapping
                      if (field.key === 'sampleDrawingMandal') {
                        if (values.district && values.district !== 'Others') {
                          fieldOptions = withOthersOption(sampleDrawingMandals.map(m => ({ label: m, value: m })));
                        } else {
                          fieldOptions = [{ label: 'Others', value: 'Others' }];
                        }
                      }
                      
                      // Special handling for active ingredient field to show dynamic inputs
                      if (field.key === 'activeIngredient') {
                        const isCombo = isCombinationProduct(values.technicalName);
                        const ingredientNames = extractIngredientNames(values.technicalName);
                        
                        if (isCombo && ingredientNames.length > 0) {
                          // Show multiple concentration inputs for combination products
                          return (
                            <div key={field.key} data-field-key={field.key} className="block">
                              <span className="mb-1 flex items-center justify-between gap-2 text-sm font-black text-slate-700 dark:text-slate-200">
                                <span>{field.label}</span>
                                <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full dark:bg-emerald-950/50 dark:text-emerald-300">Combination Product</span>
                              </span>
                              <div className="space-y-2">
                                {values.activeIngredients?.map((ai, index) => (
                                  <div key={index} className="flex items-center gap-2">
                                    <span className="min-w-[120px] text-xs font-semibold text-slate-600 dark:text-slate-300">
                                      {ai.name || `Ingredient ${index + 1}`}
                                    </span>
                                    <input
                                      type="text"
                                      value={ai.concentration}
                                      onChange={(e) => {
                                        const newActiveIngredients = [...(values.activeIngredients || [])];
                                        newActiveIngredients[index] = { ...newActiveIngredients[index], concentration: e.target.value };
                                        // Also update the legacy activeIngredient field with the full combination string
                                        const combinationString = buildActiveIngredientString(newActiveIngredients);
                                        setValues(prev => ({ 
                                          ...prev, 
                                          activeIngredients: newActiveIngredients,
                                          activeIngredient: combinationString 
                                        }));
                                      }}
                                      className="min-h-11 flex-1 rounded-lg border border-amber-200 bg-white/85 px-3 py-2 text-sm font-medium text-slate-950 outline-none transition focus:border-amber-500 focus:bg-white focus:ring-4 focus:ring-amber-100 dark:border-amber-900 dark:bg-slate-950 dark:text-white dark:focus:ring-amber-900/40"
                                      placeholder="Eg: 18% w/w or w/v"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        }
                        
                        // For single ingredient products, use the first concentration from activeIngredients array
                        const singleConcentration = values.activeIngredients?.[0]?.concentration || values.activeIngredient || '';
                        return (
                          <PdfInput
                            key={field.key}
                            field={field}
                            value={singleConcentration}
                            onChange={(value) => setField(field.key, value)}
                            options={fieldOptions}
                            values={values}
                          />
                        );
                      }
                      
                      // Skip activeIngredients array field - it's handled internally
                      if (field.key === 'activeIngredients') {
                        return null;
                      }
                      
                      // Ensure we only pass string values to PdfInput
                      const fieldValue = values[field.key];
                      if (typeof fieldValue !== 'string') {
                        return null;
                      }

                      if (field.key === 'technicalName') {
                        return (
                          <PdfInput
                            key={field.key}
                            field={field}
                            value={fieldValue}
                            onChange={(value) => setField(field.key, value)}
                            onSelectFormulation={applyCibrcFormulationSelect}
                            options={fieldOptions}
                            values={values}
                          />
                        );
                      }

                      if (field.key === 'manufacturedBy') {
                        return (
                          <PdfInput
                            key={field.key}
                            field={field}
                            value={fieldValue}
                            onChange={(value) => setField(field.key, value)}
                            onSelectManufacturer={applyOlmsManufacturerSelect}
                            options={fieldOptions}
                            values={values}
                          />
                        );
                      }
                      
                      // Show a calculator icon after stockAfterSampling field that opens the calculation modal
                      if (field.key === 'stockAfterSampling') {
                        return (
                          <div key={field.key}>
                            <PdfInput
                              field={field}
                              value={fieldValue}
                              onChange={(value) => setField(field.key, value)}
                              options={fieldOptions}
                              values={values}
                            />
                            {stockBreakdown && stockBreakdown.sampleDrawn && (
                              <button
                                type="button"
                                onClick={() => setShowStockCalcModal(true)}
                                title="Calculation"
                                className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-[#24A85C] px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:border-emerald-700 hover:bg-emerald-600"
                              >
                                <Calculator className="h-3.5 w-3.5" />
                                Calculation
                              </button>
                            )}
                          </div>
                        );
                      }
                      
                      return (
                        <PdfInput
                          key={field.key}
                          field={field}
                          value={fieldValue}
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

          <div className="mt-3 rounded-xl border-2 border-green-200 bg-gradient-to-br from-green-50/80 to-emerald-50/80 p-3 shadow-sm backdrop-blur-sm dark:border-green-800/60 dark:from-green-950/60 dark:to-emerald-950/60">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-green-500/10">
                <FileText className="h-3.5 w-3.5 text-green-600 dark:text-green-300" />
              </div>
              <p className="text-[11px] font-black uppercase tracking-widest text-green-700 dark:text-green-300">PDF Generation</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <PesticidePdfAction label="Form V(C)" busy={busy} onPreview={() => preview('VC')} onDownload={() => download('VC')} />
              <PesticidePdfAction label="Form V(D)" busy={busy} onPreview={() => preview('VD')} onDownload={() => download('VD')} />
              <PesticidePdfAction label="Form V(E)" busy={busy} onPreview={() => preview('VE')} onDownload={() => download('VE')} />
              <PesticidePdfAction label="Docket Sheet" busy={busy} onPreview={() => preview('DOCKET')} onDownload={() => download('DOCKET')} />
              <PesticidePdfAction label="All Forms" busy={busy} onPreview={previewAll} onDownload={downloadAll} primary />
            </div>
            <div className="mt-3 flex flex-col gap-2.5 border-t border-green-200/80 pt-3 dark:border-green-800/60 lg:flex-row lg:items-center lg:justify-between">
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-4 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300 lg:flex-1">
                Note: Samples are added to the Covering Letter queue only via <span className="font-black">Download All Forms → Download</span>. Preview and individual form downloads will not add them.
              </p>
              <button
                type="button"
                onClick={() => setShowCoveringLetterModal(true)}
                className="group inline-flex min-h-[42px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#0f4c29] to-[#15803D] px-5 py-2.5 text-sm font-bold text-white shadow-md shadow-emerald-950/20 ring-1 ring-[#D89B18]/25 transition-all duration-200 ease-out hover:-translate-y-0.5 hover:from-[#0b3d21] hover:to-[#166534] hover:shadow-lg active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 lg:w-auto"
              >
                <FileText className="h-4 w-4 text-[#F5D27A]" />
                <span className="whitespace-nowrap">Generate Covering Letter</span>
              </button>
            </div>
          </div>

          {showStockCalcModal && stockBreakdown && (
            <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm" onClick={() => setShowStockCalcModal(false)}>
              <div className="w-full max-w-sm overflow-hidden rounded-xl border border-[#24A85C]/30 bg-white shadow-2xl dark:border-[#24A85C]/40 dark:bg-slate-900" onClick={(e) => e.stopPropagation()}>
                <div className="border-b border-[#24A85C]/20 bg-gradient-to-r from-[#DCFCE7]/80 via-white to-[#F0FDF4] px-5 py-4 dark:border-[#24A85C]/30 dark:from-emerald-950/40 dark:via-slate-900 dark:to-green-950/40">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#24A85C] to-[#16A34A] text-white shadow-md shadow-green-600/25">
                      <Calculator className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-black uppercase tracking-widest text-[#16A34A] dark:text-[#4ADE80]">Pesticide sampling</p>
                      <h3 className="text-base font-black leading-tight text-slate-900 dark:text-white">Stock Calculation</h3>
                    </div>
                  </div>
                </div>
                <div className="space-y-2.5 px-5 py-4 text-sm">
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">Original stock:</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-white">{stockBreakdown.originalStock}</span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-slate-500 dark:text-slate-400">Sample drawn:</span>
                    <span className="text-right font-semibold text-slate-900 dark:text-white">{stockBreakdown.sampleDrawn}</span>
                  </div>
                  {stockBreakdown.hasError ? (
                    <div className="flex justify-between gap-4">
                      <span className="text-red-600 dark:text-red-400">Error:</span>
                      <span className="text-right font-semibold text-red-600 dark:text-red-400">{stockBreakdown.errorMessage}</span>
                    </div>
                  ) : (
                    <>
                      <div className="flex justify-between gap-4 rounded-lg border border-[#24A85C]/25 bg-emerald-50 px-3 py-2.5 dark:border-[#24A85C]/40 dark:bg-emerald-950/30">
                        <span className="text-slate-500 dark:text-slate-400">Balance stock:</span>
                        <span className="text-right font-black text-[#15803D] dark:text-[#4ADE80]">{stockBreakdown.balanceStock}</span>
                      </div>
                      {stockBreakdown.balanceStockInfo && (
                        <div className="flex justify-between gap-4">
                          <span className="text-slate-500 dark:text-slate-400">Equivalent (kg / litres):</span>
                          <span className="text-right font-semibold text-slate-700 dark:text-slate-300">{stockBreakdown.balanceStockInfo}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>
                <div className="border-t border-[#24A85C]/20 px-5 py-3 dark:border-[#24A85C]/30">
                  <button
                    type="button"
                    onClick={() => setShowStockCalcModal(false)}
                    className="w-full rounded-lg border border-red-600 bg-red-600 px-4 py-2 text-sm font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          )}

          {showDownloadAllDialog && (
            <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
              <div className="w-full max-w-md rounded-xl border border-emerald-200 bg-white p-6 shadow-2xl dark:border-emerald-800 dark:bg-slate-900">
                <h3 className="text-lg font-bold text-gray-900 mb-4 dark:text-white">Download All Forms</h3>
                
                <label className="flex items-start gap-3 mb-6 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={addToCoveringLetterChecked}
                    onChange={(e) => setAddToCoveringLetterChecked(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500 dark:border-slate-600"
                  />
                  <span className="text-sm text-gray-700 dark:text-slate-200">Add sample details to Covering Letter</span>
                </label>
                <p className="mb-6 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-4 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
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
                    className="px-4 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 font-bold dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
      <PesticideCoveringLetterModal
        isOpen={showCoveringLetterModal}
        onClose={() => setShowCoveringLetterModal(false)}
        officerDetails={{
          officerName: values.officerName,
          qualification: values.qualification,
          manualQualification: values.manualQualification,
          designation: values.designation,
          mandal: values.mandal,
          manualMandal: values.manualMandal,
          manualDivision: values.manualDivision,
          office: values.office,
          placeOfCollectionMandal: values.sampleDrawingMandal,
          manualPlaceOfCollection: values.manualPlaceOfCollection,
          sampleDrawingMandal: values.sampleDrawingMandal,
          district: values.district,
          manualDistrict: values.manualDistrict,
          pinCode: values.pincode,
          phone: '',
        }}
        coveringLetterDetails={coveringLetterDetailsForModal}
        onMetadataChange={(metadata) => {
          setCoveringLetterDetails({
            financialYear: metadata.year,
            letterNumber: metadata.letterNumber,
            letterDate: metadata.letterDate,
            authorityType: metadata.authorityType,
            memoNumber: metadata.daoMemoNumber,
            memoDate: metadata.daoMemoDate,
            division: metadata.division,
            officerPhone: metadata.officePhone,
          });
        }}
      />
      <PesticideInstructionModal
        isOpen={showInstructionModal}
        onClose={() => setShowInstructionModal(false)}
      />
    </div>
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

const SECTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'INSPECTOR DETAILS': UserCheck,
  'PRODUCT DETAILS': Package,
  'MANUFACTURER DETAILS': Factory,
  'DEALER DETAILS': Store,
};

const SECTION_ICON_CHIP: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
  purple: 'bg-purple-100 text-purple-600 dark:bg-purple-900/40 dark:text-purple-300',
};

function FieldSection({ title, children, color = 'slate', onReset }: { title: string; children: React.ReactNode; color?: 'emerald' | 'blue' | 'amber' | 'slate' | 'purple'; onReset?: () => void }) {
  const SectionIcon = SECTION_ICONS[title];
  const dividerStyles = {
    emerald: 'border-emerald-200 dark:border-emerald-800/60',
    blue: 'border-blue-200 dark:border-blue-800/60',
    amber: 'border-amber-200 dark:border-amber-800/60',
    slate: 'border-slate-200 dark:border-slate-700',
    purple: 'border-purple-200 dark:border-purple-800/60',
  };

  const colorStyles = {
    emerald: 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/30',
    blue: 'border-blue-200 bg-blue-50/50 dark:border-blue-800/60 dark:bg-blue-950/30',
    amber: 'border-amber-200 bg-amber-50/50 dark:border-amber-800/60 dark:bg-amber-950/30',
    slate: 'border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/60',
    purple: 'border-purple-200 bg-purple-50/50 dark:border-purple-800/60 dark:bg-purple-950/30',
  };
  
  const headerColors = {
    emerald: 'text-emerald-700 dark:text-emerald-300',
    blue: 'text-blue-700 dark:text-blue-300',
    amber: 'text-amber-700 dark:text-amber-300',
    slate: 'text-slate-700 dark:text-slate-300',
    purple: 'text-purple-700 dark:text-purple-300',
  };

  const iconButtonColors = {
    emerald: 'border-emerald-300 bg-emerald-100 text-emerald-600 hover:bg-emerald-200 dark:border-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 dark:hover:bg-emerald-900/60',
    blue: 'border-blue-300 bg-blue-100 text-blue-600 hover:bg-blue-200 dark:border-blue-700 dark:bg-blue-900/40 dark:text-blue-300 dark:hover:bg-blue-900/60',
    amber: 'border-amber-300 bg-amber-100 text-amber-600 hover:bg-amber-200 dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-300 dark:hover:bg-amber-900/60',
    slate: 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-300 dark:hover:bg-slate-600',
    purple: 'border-purple-300 bg-purple-100 text-purple-600 hover:bg-purple-200 dark:border-purple-700 dark:bg-purple-900/40 dark:text-purple-300 dark:hover:bg-purple-900/60',
  };
  
  const sectionLabels: Record<string, { label: string; subtitle: string }> = {
    'INSPECTOR DETAILS': { label: 'Inspector Details', subtitle: 'Officer credentials & collection jurisdiction' },
    'PRODUCT DETAILS': { label: 'Product Details', subtitle: 'Search registered CIB&RC formulations or enter manually' },
    'MANUFACTURER DETAILS': { label: 'Manufacturer Details', subtitle: 'Manufacturing unit, license & batch dates' },
    'DEALER DETAILS': { label: 'Dealer Details', subtitle: 'Licensee firm, address & authorization details' },
  };
  const displayMeta = sectionLabels[title];

  return (
    <div className={`rounded-xl border ${colorStyles[color]} bg-white p-4 shadow-sm transition-shadow hover:shadow-md dark:bg-slate-900`}>
      <div className={`mb-3.5 flex items-center justify-between border-b pb-2.5 ${dividerStyles[color]}`}>
        <div className="flex items-center gap-2.5">
          {SectionIcon && (
            <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${SECTION_ICON_CHIP[color]}`}>
              <SectionIcon className="h-3.5 w-3.5" />
            </span>
          )}
          <div>
            <h3 className={`text-sm font-extrabold uppercase tracking-wide ${headerColors[color]}`}>{displayMeta?.label || title}</h3>
            {displayMeta?.subtitle && (
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{displayMeta.subtitle}</p>
            )}
          </div>
        </div>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className={`inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${iconButtonColors[color]}`}
            title={`Reset ${displayMeta?.label || title}`}
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </div>
  );
}

function PdfInput({ field, value, onChange, onSelectFormulation, onSelectManufacturer, options, values }: { field: FieldConfig; value: string; onChange: (value: string) => void; onSelectFormulation?: (item: CibrcFormulation) => void; onSelectManufacturer?: (item: OlmsManufacturer) => void; options?: { label: string; value: string }[]; values?: PesticidePdfValues }) {
  const commonClass = 'w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:placeholder:text-slate-500 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20';

  const toReadableLabel = (raw: string) =>
    raw
      .toLowerCase()
      .replace(/\b\w/g, (ch) => ch.toUpperCase())
      .replace(/\bNo\.?\b/g, 'No.')
      .replace(/\bId\b/g, 'ID')
      .replace(/\bP\.T\.L\.\b/g, 'P.T.L.')
      .replace(/\bC & Da\b/g, 'C & DA')
      .replace(/\bA\.O\.\/A\.D\.A\.\/D\.D\.A\b/g, 'A.O./A.D.A./D.D.A');

  const rawLabel = field.dynamicLabel && values?.designation === 'Asst. Director of Agriculture' && field.key === 'mandal'
    ? 'DIVISION'
    : field.label;
  const displayLabel = toReadableLabel(rawLabel);
  
  const selectOptions = options || field.options || [];

  if (field.key === 'manualDivision') {
    return (
      <div data-field-key={field.key}>
        <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px] font-black tracking-wide text-slate-600 dark:text-slate-300">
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

  const inputElement = field.key === 'technicalName' && onSelectFormulation ? (
    <TechnicalNameSearchInput
      value={value}
      onChange={onChange}
      onSelect={onSelectFormulation}
      placeholder={field.placeholder}
      className={commonClass}
    />
  ) : field.key === 'manufacturedBy' && onSelectManufacturer ? (
    <ManufacturerSearchInput
      value={value}
      onChange={onChange}
      onSelect={onSelectManufacturer}
      placeholder={field.placeholder}
      className={commonClass}
    />
  ) : field.type === 'textarea' ? (
    <textarea value={value} onChange={(event) => onChange(event.target.value)} rows={2} placeholder={field.placeholder} className={commonClass} />
  ) : field.type === 'select' ? (
    <select value={value} onChange={(event) => onChange(event.target.value)} className={commonClass}>
      <option value="">Select...</option>
      {selectOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
  ) : field.type === 'date' ? (
    <input type="date" value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} className={commonClass} />
  ) : (
    <input type="text" value={value} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder} className={commonClass} />
  );

  return (
    <div data-field-key={field.key} data-validate-skip={field.key === 'otherInformation' ? '' : undefined} className={field.type === 'textarea' ? 'sm:col-span-2' : ''}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
        <span>{displayLabel}</span>
        {field.type === 'date' && value ? (
          <DateClearButton onClick={() => onChange('')} />
        ) : null}
      </div>
      {field.key === 'dealerAddress' && (
        <span className="mb-1.5 block text-[11px] font-medium leading-tight text-slate-400 dark:text-slate-500">
          {(isAssistantDirectorOfAgriculture((values?.designation ?? "")) ? effectiveLocationValue((values?.sampleDrawingMandal ?? ""), (values?.manualPlaceOfCollection ?? "")) : effectiveLocationValue((values?.mandal ?? ""), (values?.manualMandal ?? ""))) || 'Mandal'} Mandal,<br />
          {effectiveLocationValue((values?.district ?? ""), (values?.manualDistrict ?? "")) || 'District'} District. (auto-added)
        </span>
      )}
            {inputElement}
      {field.key === 'technicalName' && (
        <span className="mt-1.5 block text-[11px] font-medium leading-tight text-emerald-700/80 dark:text-emerald-400/90">
          Type to search registered formulations — selecting auto-fills Active Ingredient % and Formulation Type. Enter only the technical name.
        </span>
      )}
      {field.key === 'expiryDate' && (() => {
        const hint = evaluatePesticideDates(
          values?.sampleDrawnDate || values?.date,
          values?.manufactureDate,
          value
        );
        if (!hint) return null;
        const cls =
          hint.status === 'error'
            ? 'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/40 dark:border-red-800/60'
            : hint.status === 'warning'
              ? 'text-amber-800 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-800/60'
              : 'text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-800/60';
        return (
          <p className={`mt-1.5 rounded-md border px-2 py-1 text-[11px] font-semibold leading-snug ${cls}`}>
            {hint.message}
          </p>
        );
      })()}
      {field.key === 'manufacturedBy' && (
        <span className="mt-1.5 block text-[11px] font-medium leading-tight text-blue-700/80 dark:text-blue-400/90">
          Search by name, city, or license — auto-fills address &amp; license no.
        </span>
      )}
    </div>
  );
}

function PesticidePdfAction({ label, onPreview, onDownload, busy, primary = false }: { label: string; onPreview: () => void; onDownload: () => void; busy: boolean; primary?: boolean }) {
  return (
    <div className={`rounded-lg border p-2 ${primary ? 'border-emerald-300 bg-emerald-50 dark:border-emerald-800/60 dark:bg-emerald-950/30' : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60'}`}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <p className="truncate text-xs font-black text-slate-800 dark:text-slate-100">{label}</p>
        {primary && <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[11px] font-black uppercase text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">All</span>}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button type="button" onClick={onPreview} disabled={busy} className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-200 bg-white px-2 py-1.5 text-xs font-black text-emerald-800 hover:bg-emerald-50 disabled:opacity-60 dark:border-emerald-800 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40">
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button type="button" onClick={onDownload} disabled={busy} className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-black disabled:opacity-60 ${primary ? 'bg-[#24A85C] text-white hover:bg-emerald-600' : 'bg-slate-900 text-white hover:bg-slate-800'}`}>
          <FileText className="h-3.5 w-3.5" />
          Download
        </button>
      </div>
    </div>
  );
}

function loadDrafts(key: string = DRAFTS_KEY): SavedPesticideDraft[] {
  try {
    const raw = safeStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertDraft(drafts: SavedPesticideDraft[], draft: SavedPesticideDraft) {
  // Use case-insensitive comparison to prevent duplicates
  return [draft, ...drafts.filter((item) => item.name.trim().toLowerCase() !== draft.name.trim().toLowerCase())].slice(0, 30);
}

function archiveStatusNote(result?: { uploadStatus?: string } | null): string {
  if (!result) return '';
  return result.uploadStatus === 'saved_to_cloud'
    ? ' — saved to Records'
    : ' — saved locally, upload from Records';
}

async function downloadDoc(
  doc: { output: (type: 'blob') => Blob },
  fileName: string,
  metadata?: Record<string, unknown>,
  shouldArchive = true
) {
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

  // Auto-archive statutory pesticide document
  return await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
    filename: fileName,
    documentCategory: 'sample',
    sourceModule: 'pesticide_statutory',
    fileFormat: 'pdf',
    mimeType: 'application/pdf',
    metadata: {
      type: 'pesticide_statutory_form',
      ...metadata,
    },
  });
}

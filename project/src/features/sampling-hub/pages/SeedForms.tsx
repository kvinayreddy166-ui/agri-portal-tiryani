import { localTodayDate } from '../../../shared/utils/dateUtils';
import React, { useEffect, useState, useRef, useMemo } from 'react';
import { Eye, FileText, RotateCcw, Save, UserCheck, Store, Microscope, Sprout } from 'lucide-react';
import { SeedInstructionModal } from '../components/SeedInstructionModal';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { ActionButton as SharedActionButton } from '../../../shared/components/ui/DesignSystem';
import { FilePreviewModal } from '../../../shared/components/ui/FilePreviewModal';
import { SeedCoveringLetterModal } from '../components/SeedCoveringLetterModal';
import { SeedCompanySearchInput } from '../components/SeedCompanySearchInput';
import { SeedVarietySearchInput } from '../components/SeedVarietySearchInput';
import {
  QUALIFICATION_OPTIONS,
  TELANGANA_DISTRICTS,
  SEED_SAMPLE_DRAWAL_DESIGNATION_OPTIONS,
  getMandalsForDistrict,
  getDivisionsForDistrict,
} from '../../../shared/data/telanganaDistrictMandalData';
import { withOthersOption, effectiveLocationValue, isAssistantDirectorOfAgriculture, isAssistantDirectorOfAgricultureT, ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT, statutoryDesignationDisplay } from '../../../shared/data/assistantDirectorLocation';
import { setupPdfUnicodeFonts } from '../../../shared/lib/pdfUnicodeFonts';
import { applyDeterministicPdfMetadata } from '../../../shared/lib/pdfDeterministic';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { useAuth } from '../../../shared/context/AuthContext';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../../officers-toolkit/hooks/useOfficerJurisdictionAutofill';
import { getPincodeForMandal } from '../../../shared/data/telanganaMandalPincodes';
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import { getDefaultCoveringLetterFinancialYear } from '../hooks/useCoveringLetterMetadata';
import { evaluateSeedPackingDate, resolveFinancialYearFromDate } from '../lib/sampleDateValidation';
import { findQueuedSampleCodeMatches, normalizeDealerKey, upsertCoveringLetterSample } from '../services/coveringLetterQueue';
import { validateAllModuleFields } from '../lib/statutoryRequiredFields';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import { useSampleTargets } from '../../../shared/hooks/useSampleTargets';
import { SampleTargetSelect } from '../components/SampleTargetSelect';
import type { Dealer } from '../../../shared/types/database';
const STORAGE_KEY = 'tiryani-seed-forms-draft';
const DRAFTS_KEY = 'tiryani-seed-forms-named-drafts';
const LAST_GENERATED_KEY = 'tiryani-seed-forms-last-generated';

const PDF_FONT = 'times';
const PDF_BODY_SIZE = 12.5;
const PDF_TITLE_SIZE = 16;
const PDF_SUBTITLE_SIZE = 14;
const FORM_II_COTTON_QUANTITY = '25 G * 3';

const cropOptions = [
  'Amaranthus', 'Arhar', 'Ash Gourd', 'Bajra', 'Bajra Napier', 'Barley', 'Barnyardmillet',
  'Basil', 'Beet Root', 'Bengalgram', 'Bhendi', 'Bitter Gourd', 'Blackgram', 'Bottle Gourd',
  'Brinjal', 'Broccoli', 'Buckwheat', 'Cabbage', 'Cantaloupe', 'Capsicum', 'Cardamom',
  'Carrot', 'Castor', 'Cauliflower', 'Celery', 'Chilli', 'Chive', 'Cluster Bean',
  'Coriander', 'Cotton', 'Cowpea', 'Cucumber', 'Daincha', 'Dodamillet', 'Dolichos Bean',
  'Drumstick', 'Exotic Herbs', 'Fenugreek', 'Field Bean', 'Fodder Bajra', 'Fodder Cowpea',
  'Fodder Jowar', 'Fodder Maize', 'French Bean', 'Garden Pea', 'Gaur Cluster Bean',
  'Greengram', 'Groundnut', 'Hedge Lucerne', 'Horse Gram', 'Jute', 'Khol Khol', 'Khulfa',
  'Kohl Rabi', 'Korra', 'Lentil', 'Lettuce', 'Little Millet', 'Lucerne', 'Maize',
  'Maize Babycorn', 'Marigold', 'Mesta', 'Musk Melon', 'Mustard', 'Onion', 'Paddy',
  'Papaya', 'Pea', 'Pilli Pesara', 'Pole Bean', 'Potato', 'Prosomillet', 'Pumpkin',
  'Radish', 'Ragi', 'Rapeseed', 'Redgram', 'Ricebean', 'Ridge Gourd', 'Rosemary',
  'Rosselle', 'Safflower', 'Sesamum', 'Snake Gourd', 'Sorghum', 'Soybean', 'Spinach',
  'Sponge Gourd', 'Squash', 'Sun Hemp', 'Sunflower', 'Sweet Corn', 'Sweet Potato',
  'Thyme', 'Tinda', 'Tomato', 'Turnip', 'Watermelon', 'Wheat', 'Yardlong Beans', 'Other',
];
const natureOptions = ['Seed sample', 'Other'];

const cropQuantityMapping: Record<string, string> = {
  'Cotton': '250 Grams * 3',
  'Paddy': '400 Grams * 3',
  'Maize': '1000 Grams * 3',
  'Bajra': '150 Grams * 3',
  'Sorghum': '900 Grams * 3',
  'Safflower': '900 Grams * 3',
  'Blackgram': '1000 Grams * 3',
  'Cowpea': '1000 Grams * 3',
  'Bengalgram': '1000 Grams * 3',
  'Redgram': '1000 Grams * 3',
  'Soybean': '1000 Grams * 3',
  'Castor': '1000 Grams * 3',
  'Groundnut': '1000 Grams * 3',
  'Sunflower': '1000 Grams * 3',
  'Sesamum': '70 Grams * 3',
  'Greengram': '1000 Grams * 3',
};
const classOptions = ['Breeder Seed', 'Foundation Seed', 'Certified Seed', 'Truthfully Labelled Seed', 'Hybrid Seed', 'Other'];
const testOptions = ['Purity & Germination Test', 'Purity, Moisture & Germination Test', 'BT Protein Test', 'Genetic Purity Test', 'Seed Health Test', 'Other'];
const labOptions = [
  {
    id: 'seed-testing',
    label: 'Seed Testing Laboratory, Rajendranagar',
    value: 'The Asst. Director of Agriculture,\nSeed Testing Laboratory,\nRajendranagar,\nHyderabad - 500030.',
  },
  {
    id: 'dna-lab',
    label: 'DNA Finger Printing Lab, Old Malakpet',
    value: 'The Govt. Analyst/ADA,\nDNA Finger Printing Lab,\nOld Malakpet,\nHyderabad - 500036.',
  },
  { id: 'other', label: 'Other', value: '' },
];

const initialSeedForm = {
  officerName: '',
  designation: '',
  officeAddress: '',
  place: '',
  date: localTodayDate(),
  serialNo: '',
  codeNo: '',
  collectionDate: localTodayDate(),
  collectionPlace: '',
  nature: 'Seed sample',
  natureOther: '',
  crop: 'Paddy',
  cropOther: '',
  variety: '',
  lotNo: '',
  quantityDrawn: '',
  quantityInLot: '',
  seedClass: 'Truthfully Labelled Seed',
  seedClassOther: '',
  packingDate: '',
  sourceOfSupply: '',
  producedPackedBy: '',
  testRequired: 'Purity, Moisture & Germination Test',
  testRequiredOther: '',
  remarks: '',
  dealerName: '',
  dealerAddress: '',
  premisesLocation: '',
  costDemanded: 'No',
  costPaid: 'Not Applicable',
  labId: '',
  customLabAddress: '',
  qualification: '',
  manualQualification: '',
  district: '',
  mandal: '',
  manualDistrict: '',
  manualMandal: '',
  manualDivision: '',
  office: '',
  placeOfCollectionMandal: '',
  manualPlaceOfCollection: '',
  pinCode: '',
  placeManuallyEdited: false,
  collectionPlaceManuallyEdited: false,
  sourceOfSupplyManuallyEdited: false,
  // Covering Letter Details
  financialYear: '',
  letterNumber: '',
  letterDate: localTodayDate(),
  authorityType: 'DAO',
  memoNumber: '',
  memoDate: '',
  division: '',
  customDivision: '',
  officerPhone: '',
};

interface SeedFormsProps {
  showInstructionModal?: boolean;
  setShowInstructionModal?: (show: boolean) => void;
}

export function SeedForms({
  showInstructionModal: externalShowInstructionModal,
  setShowInstructionModal: externalSetShowInstructionModal,
}: SeedFormsProps = {}) {
  const { user } = useAuth();
  const draftsKey = user ? `${DRAFTS_KEY}_${user.id}` : DRAFTS_KEY;
  const [pdfPreview, setPdfPreview] = useState<{ url: string; name: string } | null>(null);
  const closePdfPreview = () => {
    if (pdfPreview?.url.startsWith('blob:')) URL.revokeObjectURL(pdfPreview.url);
    setPdfPreview(null);
  };
  const [internalShowInstructionModal, setInternalShowInstructionModal] = useState(true);
  const showInstructionModal = externalShowInstructionModal !== undefined ? externalShowInstructionModal : internalShowInstructionModal;
  const setShowInstructionModal = externalSetShowInstructionModal || setInternalShowInstructionModal;
  const [showCoveringLetterModal, setShowCoveringLetterModal] = useState(false);
  const [showDownloadAllDialog, setShowDownloadAllDialog] = useState(false);
  const [addToCoveringLetterChecked, setAddToCoveringLetterChecked] = useState(true);

  useOfficerJurisdictionAutofill((defaults) => {
    setForm((prev: any) =>
      patchEmptyOfficerFields(prev as Record<string, unknown>, defaults, {
        officerName: 'officerName',
        designation: 'designation',
        qualification: 'qualification',
        phone: 'officerPhone',
        district: 'district',
        division: 'division',
        mandal: 'mandal',
        pinCode: 'pinCode',
      })
    );
  });
  const [form, setForm] = useState(() => {
    try {
      const saved = safeStorage.getItem(STORAGE_KEY);
      const loaded = saved ? { ...initialSeedForm, ...JSON.parse(saved) } : { ...initialSeedForm };
      // Restore saved covering letter division so it shows in Inspector Details
      try {
        const savedCL = safeStorage.getItem('tiryani-seed-covering-letter-details');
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
      // Ensure manual edit flags are initialized for old saved drafts
      return {
        ...loaded,
        placeManuallyEdited: loaded.placeManuallyEdited ?? false,
        collectionPlaceManuallyEdited: loaded.collectionPlaceManuallyEdited ?? false,
        sourceOfSupplyManuallyEdited: loaded.sourceOfSupplyManuallyEdited ?? false,
      };
    } catch {
      return initialSeedForm;
    }
  });
  const [coveringLetterDetails, setCoveringLetterDetails] = useState(() => {
    try {
      const saved = safeStorage.getItem('tiryani-seed-covering-letter-details');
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
  // Division is now captured in Inspector Details (form.division); keep it as
  // the source for the covering letter so PDF/Word output stays unchanged.
  const coveringLetterDetailsForModal = useMemo(
    () => ({ ...coveringLetterDetails, division: form.division === 'Others' ? form.customDivision : form.division }),
    [coveringLetterDetails, form.division, form.customDivision]
  );
  const divisionOptions = useMemo(() => {
    const divisions = form.district && form.district !== 'Others'
      ? getDivisionsForDistrict(form.district)
      : [];
    return withOthersOption(divisions.map((d) => ({ label: d, value: d })));
  }, [form.district]);
  const [message, setMessage] = useState('');
  const [placeOfCollectionMandals, setPlaceOfCollectionMandals] = useState<any[]>([]);
  const isSavingDraft = useRef(false);
  const [savedDrafts, setSavedDrafts] = useState<any[]>(() => loadSeedDrafts(draftsKey));

  useEffect(() => {
    setSavedDrafts(loadSeedDrafts(draftsKey));
    setSelectedDraftName('');
  }, [draftsKey]);
  const [selectedDraftName, setSelectedDraftName] = useState('');
  const sampleDetailsRef = useRef(null);
  const dealerDetailsRef = useRef(null);
  const formGridRef = useRef<HTMLDivElement>(null);

  const validateAllFieldsFilled = (action: string) => {
    const empty = validateAllModuleFields(formGridRef.current ?? document);
    if (!empty.length) return true;
    const names = empty.slice(0, 8).map((f) => f.label);
    setMessage(`Please fill all fields before ${action}. Empty: ${names.join(', ')}${empty.length > 8 ? ` and ${empty.length - 8} more` : ''}.`);
    return false;
  };
  const { toasts, removeToast, showSuccess, showInfo, showSaved, showDeleted, showLoaded, showReset } = useToast();
  const [confirmAction, setConfirmAction] = useState<{ title: string; message?: string; action: () => void } | null>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const { dealers: directoryDealers } = useDealers('seed');
  const { targets: sampleTargets } = useSampleTargets('seed');

  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    setField('dealerName', dealer.dealer_name);
    setField('dealerAddress', dealerAddressLine(dealer));
  };

  useEffect(() => {
    safeStorage.setItem(STORAGE_KEY, JSON.stringify(form));
  }, [form]);

  // Fetch mandals for Place of Collection when ADA and district changes (for ADA, load based on District like MAO)
  useEffect(() => {
    if (isAssistantDirectorOfAgriculture(form.designation) && form.district && form.district !== 'Others') {
      const mandals = getMandalsForDistrict(form.district);
      setPlaceOfCollectionMandals(mandals);
    } else {
      setPlaceOfCollectionMandals([]);
    }
  }, [form.designation, form.district]);

  const resolved = useMemo(() => resolveSeedValues(form), [form]);
  const isCottonCrop = resolved.crop === 'Cotton';

  const setField = (key: any, value: any) => {
    setForm((current: any) => {
      if (key === 'crop') {
        const defaultQuantity = cropQuantityMapping[value] || '';
        return { ...current, crop: value, cropOther: '', quantityDrawn: defaultQuantity };
      }
      if (key === 'district') {
        // Reset manual edit flags when district changes
        return { ...current, district: value, mandal: '', manualDistrict: '', manualMandal: '', manualDivision: '', division: '', customDivision: '', placeOfCollectionMandal: '', manualPlaceOfCollection: '', place: '', pinCode: '', placeManuallyEdited: false, collectionPlaceManuallyEdited: false };
      }
      if (key === 'division') {
        return { ...current, division: value, customDivision: '' };
      }
      if (key === 'mandal') {
        // Only for non-ADA designations (MAO, etc.)
        // Only auto-populate place and collectionPlace if it has NEVER been set before (not just if currently empty)
        const resolvedDist = current.district === 'Others' ? current.manualDistrict : current.district;
        const mappedPin = value !== 'Others' ? getPincodeForMandal(resolvedDist, value) : '';
        const pinUpdate = mappedPin ? { pinCode: mappedPin } : {};
        const hasNeverBeenSet = !current.placeManuallyEdited && !current.collectionPlaceManuallyEdited;
        if (hasNeverBeenSet && value) {
          const resolvedPlace = value === 'Others' ? current.manualMandal : value;
          // Auto-populate both place and collectionPlace for all designations
          return { ...current, mandal: value, manualMandal: '', place: resolvedPlace, collectionPlace: resolvedPlace, ...pinUpdate };
        }
        return { ...current, mandal: value, manualMandal: '', ...pinUpdate };
      }
      if (key === 'manualDivision') {
        // For ADA, manual Division input - auto-populate place if never set
        const hasNeverBeenSet = !current.placeManuallyEdited && !current.collectionPlaceManuallyEdited;
        if (hasNeverBeenSet && value) {
          return { ...current, manualDivision: value, place: value, collectionPlace: value };
        }
        return { ...current, manualDivision: value };
      }
      if (key === 'manualMandal') {
        // Only auto-populate place and collectionPlace if it has NEVER been set before
        const resolvedDist = current.district === 'Others' ? current.manualDistrict : current.district;
        const mappedPin = getPincodeForMandal(resolvedDist, value);
        const pinUpdate = mappedPin ? { pinCode: mappedPin } : {};
        const hasNeverBeenSet = !current.placeManuallyEdited && !current.collectionPlaceManuallyEdited;
        if (hasNeverBeenSet && value) {
          // Auto-populate both place and collectionPlace for all designations
          return { ...current, manualMandal: value, place: value, collectionPlace: value, ...pinUpdate };
        }
        return { ...current, manualMandal: value, ...pinUpdate };
      }
      if (key === 'placeOfCollectionMandal') {
        // Auto-populate collectionPlace with selected mandal
        if (value && value !== 'Others') {
          return { ...current, placeOfCollectionMandal: value, manualPlaceOfCollection: '', collectionPlace: value };
        }
        return { ...current, placeOfCollectionMandal: value, manualPlaceOfCollection: '' };
      }
      if (key === 'manualPlaceOfCollection') {
        // Auto-populate collectionPlace with manual value
        if (value) {
          return { ...current, manualPlaceOfCollection: value, collectionPlace: value };
        }
        return { ...current, manualPlaceOfCollection: value };
      }
      if (key === 'designation') {
        // When designation changes to ADA or Mandal Agriculture Officer, auto-populate place and collectionPlace if NEVER set before
        const resolvedMandal = current.mandal === 'Others' ? current.manualMandal : current.mandal;
        const isADA = isAssistantDirectorOfAgriculture(value);
        const isADAT = isAssistantDirectorOfAgricultureT(value);
        const isMandalAO = value === 'Mandal Agriculture Officer';
        const wasADA = isAssistantDirectorOfAgriculture(current.designation);
        const wasMandalAO = current.designation === 'Mandal Agriculture Officer';
        const hasNeverBeenSet = !current.placeManuallyEdited && !current.collectionPlaceManuallyEdited;
        // Clear ADA-specific fields when switching away from ADA
        if (!isADA && wasADA) {
          return { ...current, designation: value, manualDivision: '', office: '', placeOfCollectionMandal: '', manualPlaceOfCollection: '' };
        }
        // Prefill OFFICE for Asst. Director of Agriculture (T)
        if (isADAT) {
          return { ...current, designation: value, office: ASSISTANT_DIRECTOR_T_OFFICE_DEFAULT };
        }
        // Auto-populate when switching to ADA or Mandal Agriculture Officer and place has never been set
        if ((isADA && !wasADA || isMandalAO && !wasMandalAO) && hasNeverBeenSet && resolvedMandal) {
          // Auto-populate both place and collectionPlace for both ADA and Mandal Agriculture Officer
          return { ...current, designation: value, place: resolvedMandal, collectionPlace: resolvedMandal };
        }
        return { ...current, designation: value };
      }
      if (key === 'qualification') {
        return { ...current, qualification: value, manualQualification: '' };
      }
      if (key === 'place') {
        // Mark as manually edited when user changes it (even if deleting)
        return { ...current, place: value, placeManuallyEdited: true };
      }
      if (key === 'collectionPlace') {
        // Mark as manually edited when user changes it (even if deleting)
        return { ...current, collectionPlace: value, collectionPlaceManuallyEdited: true };
      }
      if (key === 'date') {
        // Sync collectionDate and auto-fill Financial Year from the drawn date
        const nextFy = resolveFinancialYearFromDate(value);
        return {
          ...current,
          date: value,
          collectionDate: value,
          ...(nextFy ? { financialYear: nextFy } : {}),
        };
      }
      if (key === 'sourceOfSupply') {
        // Mark as manually edited when user changes it
        return { ...current, sourceOfSupply: value, sourceOfSupplyManuallyEdited: true };
      }
      if (key === 'producedPackedBy') {
        // Auto-fill sourceOfSupply when producedPackedBy changes (if not manually edited)
        const shouldAutoFill = isCottonCrop && value && !current.sourceOfSupplyManuallyEdited;
        return { 
          ...current, 
          producedPackedBy: value,
          sourceOfSupply: shouldAutoFill ? value : current.sourceOfSupply
        };
      }
      return { ...current, [key]: value };
    });
    setMessage('');
  };

  const saveDraft = () => {
    // Prevent race conditions from rapid clicks
    if (isSavingDraft.current) {
      return;
    }
    
    // Use Code No. of sample as the draft identifier
    const code = (form.codeNo || '').trim();
    
    if (!code) {
      showInfo('Please enter Code No. of sample', 'Code No. of sample is required to save draft.', 4000);
      return;
    }
    
    isSavingDraft.current = true;
    try {
      // Exclude covering letter fields from draft - they are independently persisted
      const {
        financialYear: _financialYear,
        letterNumber: _letterNumber,
        letterDate: _letterDate,
        authorityType: _authorityType,
        memoNumber: _memoNumber,
        memoDate: _memoDate,
        division: _division,
        customDivision: _customDivision,
        officerPhone: _officerPhone,
        ...draftForm
      } = form;
      const isExisting = savedDrafts.some((item: any) => item.name.trim().toLowerCase() === code.toLowerCase());
      const nextDrafts = upsertSeedDraft(savedDrafts, { name: code, form: draftForm, updatedAt: Date.now() });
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
      title: 'Reset seed form draft?',
      message: 'All entered data will be cleared.',
      action: () => {
        setForm(initialSeedForm);
        safeStorage.removeItem(STORAGE_KEY);
        setSelectedDraftName('');
        setMessage('Draft reset successfully.');
        setResetSpinKey((key) => key + 1);
        showReset('Draft Reset', 'The form has been cleared.', 4000);
      },
    });
  };

  const loadDraft = (name: any) => {
    // Use case-insensitive comparison for loading
    const draft = savedDrafts.find((item) => item.name.trim().toLowerCase() === name.trim().toLowerCase());
    if (!draft) return;
    // Preserve current covering letter details - they are independently persisted
    const { financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone } = form;
    setForm({ 
      ...initialSeedForm, 
      ...draft.form,
      // Restore covering letter details
      financialYear, letterNumber, letterDate, authorityType, memoNumber, memoDate, division, customDivision, officerPhone 
    });
    setSelectedDraftName(draft.name);
    showLoaded('Draft Loaded Successfully', 'Your saved draft has been loaded successfully.', 4000);
  };

  const deleteDraft = () => {
    const name = (selectedDraftName || form.codeNo || '').trim();
    if (!name) {
      showInfo('No Draft Found', 'There is no saved draft to delete.', 4000);
      return;
    }
    setConfirmAction({
      title: `Delete saved draft "${name}"?`,
      message: 'The saved draft will be removed permanently.',
      action: () => {
        // Use case-insensitive comparison for deletion
        const nextDrafts = savedDrafts.filter((item: any) => item.name.trim().toLowerCase() !== name.toLowerCase());
        safeStorage.setItem(draftsKey, JSON.stringify(nextDrafts));
        setSavedDrafts(nextDrafts);
        // Clear auto-save storage to prevent the deleted draft from reappearing
        safeStorage.removeItem(STORAGE_KEY);
        // Reset ALL draft-owned state to initial values (excluding covering letter details)
        setForm(initialSeedForm);
        setSelectedDraftName('');
        showDeleted('Draft Deleted Successfully', 'The saved draft has been deleted permanently.', 4000);
      },
    });
  };

  const buildValidatedPdf = async (kind: any, { skipValidation = false }: { skipValidation?: boolean } = {}) => {
    if (!skipValidation) {
      if (!validateAllFieldsFilled('downloading')) return null;
    }

    try {
      return await buildSeedPdf(kind, form);
    } catch (error) {
      console.error('Seed PDF generation failed:', error);
      showInfo('PDF Generation Failed', 'Please check the entered details and try again.', 4000);
      return null;
    }
  };

  const completeGenerate = async (kind: any, queueNote?: string) => {
    const doc = await buildValidatedPdf(kind, { skipValidation: kind !== 'ALL' });
    if (!doc) return;
    const metadata = {
      type: 'seed_statutory_form',
      commodity: 'seed',
      kind,
      productName: form.variety || form.kindVariety || form.crop || form.seedName || `Seed Form ${kind}`,
      firmName: form.dealerName || form.vendorName || form.firmName || '',
      firmAddress: form.dealerAddress || form.place || form.premisesLocation || '',
      codeNo: form.codeNo || form.sampleCode || '',
      samplingDate: form.date || form.collectionDate || '',
      officerName: form.officerName || form.inspectorName || '',
      payload: form,
    };
    try {
      const fileName = seedFileName(kind, form);
      const archiveResult = await downloadSeedDoc(doc, fileName, metadata, kind === 'ALL');
      rememberSeedGeneratedData(form);
      const pdfBlob = doc.output('blob');
      showSuccess(
        `PDF Downloaded Successfully${archiveStatusNote(archiveResult)}`,
        queueNote ? `${fileName} • ${queueNote}` : fileName,
        8000,
        createOpenDownloadAction({ blob: pdfBlob, filename: fileName, mimeType: 'application/pdf' })
      );
    } catch (error) {
      console.error('Download failed, opening in new tab:', error);
      const targetWindow = openBlankSeedPdfTab();
      const archiveResult = await openSeedDocInTab(doc, seedFileName(kind, form), targetWindow, metadata, kind === 'ALL');
      rememberSeedGeneratedData(form);
      showInfo(`Preview Opened${archiveStatusNote(archiveResult)}`, 'PDF opened in a new tab (download failed).', 4000);
    }
  };

  const generate = async (kind: any) => {
    if (kind === 'ALL') {
      setShowDownloadAllDialog(true);
      return;
    }
    await completeGenerate(kind);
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
          const sampleCode = form.codeNo.trim();
          if (sampleCode) {
            const quantityValue = cropQuantityMapping[form.crop] || form.quantityDrawn || '';
            const numericQuantity = quantityValue.match(/^\d+/)?.[0] || quantityValue;
            const result = upsertCoveringLetterSample('seed', {
              sampleCode,
              seedName: form.crop || '',
              variety: form.variety || '',
              quantity: numericQuantity,
              dateOfSampling: (form.date || form.collectionDate || '').trim(),
              isCotton: (form.crop || '').toLowerCase().includes('cotton'),
              batchNo: (form.lotNo || '').trim() || undefined,
              mandal: (isAssistantDirectorOfAgriculture(form.designation)
                ? effectiveLocationValue(form.placeOfCollectionMandal, form.manualPlaceOfCollection)
                : effectiveLocationValue(form.mandal, form.manualMandal)) || undefined,
              district: effectiveLocationValue(form.district, form.manualDistrict) || undefined,
              firmName: (form.dealerName || form.vendorName || form.firmName || '').trim() || undefined,
              firmAddress: (form.dealerAddress || '').trim() || undefined,
              sourceOfSupply: (form.sourceOfSupply || '').trim() || undefined,
              packingDate: (form.packingDate || '').trim() || undefined,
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

      await completeGenerate('ALL', queueNote);
    };

    // Warn when the same sample code is already queued for a different dealer —
    // continuing would overwrite that dealer's sample record.
    if (addToCoveringLetterChecked) {
      const sampleCode = form.codeNo.trim();
      if (sampleCode) {
        const dealerKey = normalizeDealerKey(form.dealerName || form.vendorName || form.firmName);
        const conflict = findQueuedSampleCodeMatches('seed', sampleCode)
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

  const completePreview = async (kind: any) => {
    const mobileTab = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? window.open('', '_blank') : null;
    const doc = await buildValidatedPdf(kind, { skipValidation: true });
    if (!doc) {
      mobileTab?.close();
      return;
    }
    const fileName = seedFileName(kind, form);
    const blobUrl = URL.createObjectURL(doc.output('blob'));
    if (mobileTab) {
      mobileTab.opener = null;
      mobileTab.location.href = blobUrl;
    } else {
      setPdfPreview({ url: blobUrl, name: fileName });
    }
    rememberSeedGeneratedData(form);
    showInfo('Preview Opened', mobileTab ? 'PDF preview opened in a new tab.' : 'PDF preview opened.', 4000);
  };

  const preview = async (kind: any) => {
    await completePreview(kind);
  };

  const resetSampleDetails = () => {
    setForm((prev: any) => ({
      ...prev,
      serialNo: '',
      codeNo: '',
      collectionDate: localTodayDate(),
      collectionPlace: '',
      nature: 'Seed sample',
      natureOther: '',
      crop: 'Paddy',
      cropOther: '',
      variety: '',
      lotNo: '',
      quantityDrawn: '',
      quantityInLot: '',
      seedClass: 'Truthfully Labelled Seed',
      seedClassOther: '',
      packingDate: '',
      sourceOfSupply: '',
      producedPackedBy: '',
      testRequired: 'Purity, Moisture & Germination Test',
      testRequiredOther: '',
      placeManuallyEdited: false,
      collectionPlaceManuallyEdited: false,
      sourceOfSupplyManuallyEdited: false,
      remarks: '',
    }));
    setSelectedDraftName('');
    setMessage('Sample details reset successfully.');
  };

  const resetDealerDetails = () => {
    setForm((prev: any) => ({
      ...prev,
      dealerName: '',
      dealerAddress: '',
      premisesLocation: '',
      costDemanded: 'No',
      costPaid: 'Not Applicable',
    }));
    setSelectedDraftName('');
    setMessage('Dealer details reset successfully.');
  };

  const resetLaboratoryDetails = () => {
    setForm((prev: any) => ({
      ...prev,
      labId: '',
      customLabAddress: '',
    }));
    setSelectedDraftName('');
    setMessage('Laboratory details reset successfully.');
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
      
      <div className="mb-2 rounded-xl border border-orange-200/50 dark:border-orange-800/50 bg-gradient-to-br from-orange-50/80 dark:from-orange-950/80 to-rose-50/80 dark:to-rose-950/80 p-3 shadow-sm backdrop-blur-sm">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-orange-500/10">
              <Save className="h-3.5 w-3.5 text-orange-600 dark:text-orange-300" />
            </div>
            <p className="text-xs font-semibold text-orange-800 dark:text-orange-300">Saved Drafts</p>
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
                ? 'border-orange-400 bg-orange-50 text-orange-700 focus:border-orange-500 focus:bg-orange-100 focus:ring-2 focus:ring-orange-100/50 dark:border-orange-700 dark:bg-orange-950/50 dark:text-orange-200 dark:focus:bg-orange-900/50'
                : 'border-orange-200 bg-white/90 text-slate-900 focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-100/50 dark:border-orange-800/60 dark:bg-orange-950/40 dark:text-orange-200 dark:focus:bg-orange-900/50'
            }`}
            title={selectedDraftName || 'Load saved draft...'}
          >
            <option value="">Load saved draft...</option>
            {savedDrafts.map((draft) => (
              <option key={draft.name} value={draft.name} className={selectedDraftName.trim().toLowerCase() === draft.name.trim().toLowerCase() ? 'bg-orange-50 text-orange-700 font-bold dark:bg-orange-900/50 dark:text-orange-200' : ''}>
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

      {message && (
        <div className="mb-3 rounded-lg border border-red-600 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-bold text-red-600 dark:text-red-300">
          {message}
        </div>
      )}

      <div ref={formGridRef} className="grid gap-3 lg:grid-cols-2">
        <Card title="INSPECTOR DETAILS" color="emerald">
          <Input label="INSPECTOR NAME" value={form.officerName} onChange={(value: any) => setField('officerName', value)} />
          <Select label="Qualification" value={form.qualification} onChange={(value: any) => setField('qualification', value)} options={QUALIFICATION_OPTIONS} />
          {form.qualification === 'Others' && <Input label="Enter qualification" value={form.manualQualification} onChange={(value: any) => setField('manualQualification', value)} />}
          <Select label="Designation" value={form.designation} onChange={(value: any) => setField('designation', value)} options={SEED_SAMPLE_DRAWAL_DESIGNATION_OPTIONS} />
          {isAssistantDirectorOfAgricultureT(form.designation) && (
            <div data-field-key="office" className="contents"><Input label="OFFICE" value={form.office} onChange={(value: any) => setField('office', value)} placeholder="Enter Office" /></div>
          )}
          <Select label="District" value={form.district} onChange={(value: any) => setField('district', value)} options={withOthersOption(TELANGANA_DISTRICTS.map(toOption))} />
          {form.district === 'Others' && <div data-field-key="manualDistrict" className="contents"><Input label="Enter district name" value={form.manualDistrict} onChange={(value: any) => setField('manualDistrict', value)} /></div>}
          {isAssistantDirectorOfAgriculture(form.designation) ? (
            <>
              {!isAssistantDirectorOfAgricultureT(form.designation) && (
                <div data-field-key="manualDivision" className="contents"><DivisionPicker label="DIVISION" district={effectiveLocationValue(form.district, form.manualDistrict)} value={form.manualDivision} onChange={(value: any) => setField('manualDivision', value)} inputPlaceholder="Enter Division Name" /></div>
              )}
              <div data-field-key="placeOfCollectionMandal" className="contents"><Select label="PLACE OF COLLECTION (MANDAL)" value={form.placeOfCollectionMandal} onChange={(value: any) => setField('placeOfCollectionMandal', value)} options={form.district && form.district !== 'Others' ? withOthersOption(placeOfCollectionMandals.map(toOption)) : [{ label: 'Others', value: 'Others' }]} /></div>
              {form.placeOfCollectionMandal === 'Others' && <div data-field-key="manualPlaceOfCollection" className="contents"><Input label="ENTER PLACE OF COLLECTION / MANDAL NAME" value={form.manualPlaceOfCollection} onChange={(value: any) => setField('manualPlaceOfCollection', value)} /></div>}
            </>
          ) : (
            <>
              <Select label="DIVISION" value={form.division} onChange={(value: any) => setField('division', value)} options={divisionOptions} />
              {form.division === 'Others' && <Input label="Enter division name" value={form.customDivision} onChange={(value: any) => setField('customDivision', value)} />}
              <Select label="Mandal" value={form.mandal} onChange={(value: any) => setField('mandal', value)} options={form.district && form.district !== 'Others' ? withOthersOption(getMandalsForDistrict(form.district).map(toOption)) : [{ label: 'Others', value: 'Others' }]} />
              {form.mandal === 'Others' && <div data-field-key="manualMandal" className="contents"><Input label="Enter mandal name" value={form.manualMandal} onChange={(value: any) => setField('manualMandal', value)} /></div>}
            </>
          )}
          <Input label="PIN CODE" value={form.pinCode} onChange={(value: any) => setField('pinCode', value)} />
          <Input label="Date" type="date" value={form.date} onChange={(value: any) => setField('date', value)} />
        </Card>

        <Card title="LABORATORY DETAILS" color="blue" onReset={resetLaboratoryDetails}>
          <Select label="To Address / Laboratory" value={form.labId} onChange={(value: any) => setField('labId', value)} options={labOptions.map((item) => ({ label: item.label, value: item.id }))} />
          {form.labId === 'other' ? (
            <Input label="Custom laboratory address" value={form.customLabAddress} onChange={(value: any) => setField('customLabAddress', value)} textarea />
          ) : (
            <p className="whitespace-pre-line rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2 text-xs font-semibold text-slate-600 dark:text-slate-300">{resolved.labAddress}</p>
          )}
        </Card>

        <div ref={sampleDetailsRef}>
        <Card title="SAMPLE DETAILS" color="amber" onReset={resetSampleDetails}>
          <SampleTargetSelect
            targets={sampleTargets}
            onPick={(code) => setField('codeNo', code)}
            label="Select sample code"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Input label="Serial No. of sample" value={form.serialNo} onChange={(value: any) => setField('serialNo', value)} />
            <div data-field-key="codeNo" className="contents"><Input label="Code No. of sample" value={form.codeNo} onChange={(value: any) => setField('codeNo', value)} /></div>
          </div>
          <SelectWithOther label="Nature of article submitted" valueKey="nature" otherKey="natureOther" form={form} setField={setField} options={natureOptions} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div data-field-key="crop" className="contents"><SelectWithOther label="Crop" valueKey="crop" otherKey="cropOther" form={form} setField={setField} options={cropOptions} /></div>
            <div data-field-key="variety" className="contents">
              <SeedVarietySearchInput
                label="Variety"
                value={form.variety}
                onChange={(value: any) => setField('variety', value)}
                crop={resolved.crop}
                company={form.sourceOfSupply}
              />
            </div>
            <Input label="Lot No. of sample" value={form.lotNo} onChange={(value: any) => setField('lotNo', value)} />
            <Input label="Quantity of sample drawn" value={form.quantityDrawn} onChange={(value: any) => setField('quantityDrawn', value)} />
            <Input label="Quantity of sample in lot" value={form.quantityInLot} onChange={(value: any) => setField('quantityInLot', value)} />
            <SelectWithOther label="Class / Origin of seed" valueKey="seedClass" otherKey="seedClassOther" form={form} setField={setField} options={classOptions} />
            <div>
              <Input label="Date of packing" type="date" value={form.packingDate} onChange={(value: any) => setField('packingDate', value)} />
              {(() => {
                const hint = evaluateSeedPackingDate(form.date || form.collectionDate, form.packingDate);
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
            </div>
          </div>
          {isCottonCrop && <Input label="Produced & Packed by" value={form.producedPackedBy} onChange={(value: any) => setField('producedPackedBy', value)} placeholder="Enter Producer Details" textarea />}
          <SeedCompanySearchInput label="Source of supply" value={form.sourceOfSupply} onChange={(value: any) => setField('sourceOfSupply', value)} placeholder="Search seed company or enter distributor / marketer details" />
          <SelectWithOther label="Kind of test required" valueKey="testRequired" otherKey="testRequiredOther" form={form} setField={setField} options={testOptions} />
          <Input label="Remarks" value={form.remarks} onChange={(value: any) => setField('remarks', value)} textarea skipValidation />
        </Card>
        </div>

        <div ref={dealerDetailsRef}>
        <Card title="DEALER DETAILS" color="maroon" onReset={resetDealerDetails}>
          <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
          <div data-field-key="dealerName" className="contents"><Input label="Dealer / Party name" value={form.dealerName} onChange={(value: any) => setField('dealerName', value)} /></div>
          <label>
            <span className="mb-0.5 block text-[11px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">Dealer / Party address</span>
            <span className="mb-1 block text-[11px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
              {(isAssistantDirectorOfAgriculture(form.designation) ? effectiveLocationValue(form.placeOfCollectionMandal, form.manualPlaceOfCollection) : effectiveLocationValue(form.mandal, form.manualMandal)) || 'Mandal'} Mandal,<br />
              {effectiveLocationValue(form.district, form.manualDistrict) || 'District'} District. (auto-added)
            </span>
            <textarea rows={2} value={form.dealerAddress} onChange={(event) => setField('dealerAddress', event.target.value)} placeholder="D.No, Road, Village" className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 text-sm text-slate-950 dark:text-white outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-100" />
          </label>
          <div className="grid gap-2 sm:grid-cols-2">
            <Select label="Cost of sample demanded" value={form.costDemanded} onChange={(value: any) => setField('costDemanded', value)} options={['Yes', 'No'].map(toOption)} />
            <Select label="Cost paid" value={form.costPaid} onChange={(value: any) => setField('costPaid', value)} options={['Paid', 'Not Paid', 'Not Applicable'].map(toOption)} />
          </div>
        </Card>
        </div>
      </div>

      <div className="mt-3 rounded-xl border-2 border-green-200 dark:border-green-800/50 bg-gradient-to-br from-green-50/80 dark:from-green-950/80 to-emerald-50/80 dark:to-emerald-950/80 p-3 shadow-sm backdrop-blur-sm">
        <div className="flex items-center gap-2 mb-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-green-500/10">
            <FileText className="h-3.5 w-3.5 text-green-600 dark:text-green-300" />
          </div>
          <p className="text-[11px] font-black uppercase tracking-widest text-green-700 dark:text-green-300">PDF Generation</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {isCottonCrop && <PdfAction label="Form I" onPreview={() => preview('I')} onDownload={() => generate('I')} />}
          {isCottonCrop && <PdfAction label="Form II" onPreview={() => preview('II')} onDownload={() => generate('II')} />}
          <PdfAction label="Form V" onPreview={() => preview('V')} onDownload={() => generate('V')} />
          <PdfAction label="Form VI Notice" onPreview={() => preview('VI')} onDownload={() => generate('VI')} />
          <PdfAction label="Form VIII" onPreview={() => preview('VIII')} onDownload={() => generate('VIII')} />
          <PdfAction label="Information Slip" onPreview={() => preview('SLIP')} onDownload={() => generate('SLIP')} />
          <PdfAction label="All Forms" onPreview={() => preview('ALL')} onDownload={() => generate('ALL')} primary />
        </div>
        <div className="mt-3 flex flex-col gap-2.5 border-t border-green-200/80 pt-3 dark:border-green-800/60 lg:flex-row lg:items-center lg:justify-between">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-bold leading-4 text-amber-700 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-300 lg:flex-1">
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

      <SeedInstructionModal
        isOpen={showInstructionModal}
        onClose={() => setShowInstructionModal(false)}
      />
      <SeedCoveringLetterModal
        isOpen={showCoveringLetterModal}
        onClose={() => setShowCoveringLetterModal(false)}
        officerDetails={{
          officerName: form.officerName,
          qualification: form.qualification,
          manualQualification: form.manualQualification,
          designation: form.designation,
          mandal: form.mandal,
          manualMandal: form.manualMandal,
          manualDivision: form.manualDivision,
          office: form.office,
          placeOfCollectionMandal: form.placeOfCollectionMandal,
          manualPlaceOfCollection: form.manualPlaceOfCollection,
          district: form.district,
          manualDistrict: form.manualDistrict,
          pinCode: form.pinCode,
          phone: '',
        }}
        coveringLetterDetails={coveringLetterDetailsForModal}
        laboratoryAddress={resolved.labAddress}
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
  'LABORATORY DETAILS': Microscope,
  'SAMPLE DETAILS': Sprout,
  'DEALER DETAILS': Store,
};

const SECTION_ICON_CHIP: Record<string, string> = {
  emerald: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/40 dark:text-emerald-300',
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/40 dark:text-blue-300',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/40 dark:text-amber-300',
  maroon: 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-300',
  slate: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300',
};

function Card({ title, children, color = 'slate', onReset }: any) {
  const SectionIcon = SECTION_ICONS[title];
  const dividerStyles: Record<string, string> = {
    emerald: 'border-emerald-200 dark:border-emerald-800/60',
    blue: 'border-blue-200 dark:border-blue-800/60',
    amber: 'border-amber-200 dark:border-amber-800/60',
    maroon: 'border-red-700 dark:border-red-800/60',
    slate: 'border-slate-200 dark:border-slate-700',
  };

  const colorStyles: Record<string, string> = {
    emerald: 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-800/60 dark:bg-emerald-950/30',
    blue: 'border-blue-200 bg-blue-50/50 dark:border-blue-800/60 dark:bg-blue-950/30',
    amber: 'border-amber-200 bg-amber-50/50 dark:border-amber-800/60 dark:bg-amber-950/30',
    maroon: 'border-red-700 bg-red-50/50 dark:border-red-800/60 dark:bg-red-950/30',
    slate: 'border-slate-200 bg-slate-50/50 dark:border-slate-700 dark:bg-slate-800/60',
  };
  
  const headerColors: Record<string, string> = {
    emerald: 'text-emerald-700 dark:text-emerald-300',
    blue: 'text-blue-700 dark:text-blue-300',
    amber: 'text-amber-700 dark:text-amber-300',
    maroon: 'text-red-800 dark:text-red-300',
    slate: 'text-slate-700 dark:text-slate-300',
  };

  const iconButtonColors: Record<string, string> = {
    emerald: 'border-emerald-200 text-emerald-400 hover:bg-emerald-50 hover:text-emerald-600 dark:border-emerald-800 dark:text-emerald-400 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300',
    blue: 'border-blue-200 text-blue-400 hover:bg-blue-50 hover:text-blue-600 dark:border-blue-800 dark:text-blue-400 dark:hover:bg-blue-950/40 dark:hover:text-blue-300',
    amber: 'border-amber-200 text-amber-400 hover:bg-amber-50 hover:text-amber-600 dark:border-amber-800 dark:text-amber-400 dark:hover:bg-amber-950/40 dark:hover:text-amber-300',
    maroon: 'border-red-200 text-red-400 hover:bg-red-50 hover:text-red-600 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300',
    slate: 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-600 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200',
  };
  
  const sectionSubtitles: Record<string, string> = {
    'INSPECTOR DETAILS': 'Officer credentials & collection jurisdiction',
    'LABORATORY DETAILS': 'Target STL & dispatch address',
    'SAMPLE DETAILS': 'Crop, Notified/Private variety, lot & source details',
    'DEALER DETAILS': 'Dealer firm, address & seed license details',
  };
  const subtitle = sectionSubtitles[title];
  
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
            <h3 className={`text-sm font-extrabold uppercase tracking-wide ${headerColors[color]}`}>{title}</h3>
            {subtitle && <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
        </div>
        {onReset && (
          <button
            type="button"
            onClick={onReset}
            className={`inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition ${iconButtonColors[color]}`}
            title={`Reset ${title}`}
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reset</span>
          </button>
        )}
      </div>
      <div className="grid gap-2.5">{children}</div>
    </div>
  );
}

function Input({ label, value, onChange, type = 'text', textarea = false, placeholder = '', skipValidation = false }: any) {
  const className = 'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20';
  return (
    <div data-validate-skip={skipValidation ? '' : undefined}>
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">
        <span>{label}</span>
        {type === 'date' && value ? (
          <DateClearButton onClick={() => onChange('')} />
        ) : null}
      </div>
      {textarea ? (
        <textarea rows={2} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={className} />
      ) : (
        <input type={type} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} className={className} />
      )}
    </div>
  );
}

function Select({ label, value, onChange, options }: any) {
  return (
    <label>
      <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-slate-700 dark:text-slate-200">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 px-3 py-2 text-sm text-slate-900 dark:text-white outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/15 dark:focus:bg-slate-800 dark:focus:ring-emerald-500/20">
        <option value="">Select...</option>
        {options.map((option: any) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function SelectWithOther({ label, valueKey, otherKey, form, setField, options }: any) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <Select label={label} value={form[valueKey]} onChange={(value: any) => setField(valueKey, value)} options={options.map(toOption)} />
      {form[valueKey] === 'Other' && (
        <Input label={`${label} - Other`} value={form[otherKey]} onChange={(value: any) => setField(otherKey, value)} />
      )}
    </div>
  );
}

function PdfAction({ label, onPreview, onDownload, primary = false }: any) {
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
          className="inline-flex items-center justify-center gap-1 rounded-md border border-emerald-200 dark:border-emerald-800/50 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs font-black text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50"
        >
          <Eye className="h-3.5 w-3.5" />
          Preview
        </button>
        <button
          type="button"
          onClick={onDownload}
          className={`inline-flex items-center justify-center gap-1 rounded-md px-2 py-1.5 text-xs font-black ${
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

function toOption(value: any) {
  return { label: value, value };
}

function resolveSeedValues(form: any) {
  const lab = labOptions.find((item) => item.id === form.labId) || labOptions[0];
  const fromPlace = String(form.place || '').trim();
  const resolvedDistrict = effectiveLocationValue(form.district, form.manualDistrict);
  const resolvedQualification = form.qualification === 'Others' ? form.manualQualification : form.qualification;
  const officerNameWithQualification = form.officerName && resolvedQualification 
    ? `${form.officerName}, ${resolvedQualification}`
    : form.officerName;
  
  // Check if ADA is selected to determine whether to use Division or Mandal
  const isADA = isAssistantDirectorOfAgriculture(form.designation);
  
  // For ADA: use manual Division input and Place of Collection (Mandal) dropdown
  // For others: use Mandal dropdown with effective value
  let resolvedLocation = '';
  let locationLabel = '';
  if (isADA) {
    // For ADA, from/sender address uses the DIVISION value; for ADA (T) it uses the OFFICE value
    resolvedLocation = isAssistantDirectorOfAgricultureT(form.designation) ? (form.office || '').trim() : form.manualDivision.trim();
    locationLabel = isAssistantDirectorOfAgricultureT(form.designation) ? '' : 'Division';
  } else {
    const resolvedMandal = effectiveLocationValue(form.mandal, form.manualMandal);
    resolvedLocation = resolvedMandal;
    locationLabel = 'Mandal';
  }
  
  // Place of collection always comes from the selected mandal: PLACE OF COLLECTION (MANDAL)
  // for ADA designations, otherwise the Mandal selection (falling back to the entered value).
  const resolvedCollectionPlace = isAssistantDirectorOfAgriculture(form.designation)
    ? effectiveLocationValue(form.placeOfCollectionMandal, form.manualPlaceOfCollection)
    : effectiveLocationValue(form.mandal, form.manualMandal) || form.collectionPlace;
  const resolvedPlace = isADA ? resolvedCollectionPlace : (fromPlace || resolvedCollectionPlace);
  
  // Format district with PIN code for Form V and Form II
  const districtWithPinCode = form.pinCode 
    ? `${resolvedDistrict} -${form.pinCode}`
    : resolvedDistrict;
  
  return {
    ...form,
    place: resolvedPlace,
    collectionPlace: resolvedCollectionPlace,
    collectionDate: form.date || form.collectionDate,
    crop: form.crop === 'Other' ? form.cropOther : form.crop,
    nature: form.nature === 'Other' ? form.natureOther : form.nature,
    seedClass: form.seedClass === 'Other' ? form.seedClassOther : form.seedClass,
    testRequired: form.testRequired === 'Other' ? form.testRequiredOther : form.testRequired,
    labAddress: form.labId === 'other' ? form.customLabAddress : (form.labId === '' ? '' : lab.value),
    fromAddress: [officerNameWithQualification, statutoryDesignationDisplay(form.designation), resolvedLocation ? [resolvedLocation, locationLabel].filter(Boolean).join(' ') : '', districtWithPinCode].filter(Boolean).join('\n'),
    senderAddress: [statutoryDesignationDisplay(form.designation), resolvedLocation ? [resolvedLocation, locationLabel].filter(Boolean).join(' ') : '', districtWithPinCode].filter(Boolean).join('\n'),
    district: resolvedDistrict,
    districtWithPinCode: districtWithPinCode,
  };
}

function isCottonSeedForm(form: any) {
  return resolveSeedValues(form).crop === 'Cotton';
}

async function buildSeedPdf(kind: any, form: any) {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  applyDeterministicPdfMetadata(doc, `${kind}|${form?.codeNo || ''}|${form?.date || form?.collectionDate || ''}`);
  await setupPdfUnicodeFonts(doc);
  doc.setProperties({ title: `Seed Form ${kind}`, creator: 'AGRONIX' });

  // Add watermark to initial page
  await drawWatermark(doc);

  if (kind === 'ALL') {
    if (isCottonSeedForm(form)) {
      drawSeedFormI(doc, form);
      doc.addPage();
      await drawWatermark(doc);
      drawSeedFormII(doc, form);
      doc.addPage();
      await drawWatermark(doc);
    }
    drawSeedFormV(doc, form);
    doc.addPage();
    await drawWatermark(doc);
    drawSeedFormVI(doc, form);
    doc.addPage();
    await drawWatermark(doc);
    drawSeedFormVIII(doc, form);
    await drawInfoSlips(doc, form, true);
    return doc;
  }

  if (kind === 'I') drawSeedFormI(doc, form);
  if (kind === 'II') drawSeedFormII(doc, form);
  if (kind === 'V') drawSeedFormV(doc, form);
  if (kind === 'VI') drawSeedFormVI(doc, form);
  if (kind === 'VIII') drawSeedFormVIII(doc, form);
  if (kind === 'SLIP') await drawInfoSlips(doc, form, false);
  return doc;
}

function drawSeedFormII(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  title(doc, p, 'ENVIRONMENT (PROTECTION) RULES, 1986', 'FORM II (SEE RULE 8)', 'MEMORANDUM TO GOVERNMENT ANALYST');
  drawFromTo(doc, p, r);
  para(doc, p, 'The portion of sample described below is sent herewith for analysis under Rule 6 of the Environment (Protection) Rules, 1986.');
  richPara(doc, p, [{ text: 'The portion of sample has been marked by me with the following mark:', bold: true }]);
  details(doc, p, [
    ['1. Serial No. of the sample', r.serialNo],
    ['2. Code No. of the sample', r.codeNo],
    ['3. Date and place of collection', `${fmtDate(r.collectionDate)} - ${r.collectionPlace}`],
    ['4. Nature of article submitted', r.nature],
    ['5. Crop & Variety', `${r.crop} - ${r.variety}`],
    ['6. Lot No. of the sample', r.lotNo],
    ['7. Quantity of sample drawn', FORM_II_COTTON_QUANTITY],
    ['8. Name and designation of the person who sends the sample', r.fromAddress],
  ]);
  footer(doc, p, r, { compact: true });
}

function drawSeedFormV(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  title(doc, p, 'FORM V', '', 'MEMORANDUM TO GOVERNMENT ANALYST');
  drawFromTo(doc, p, r);
  // Move bottom section upward by 4 units
  p.y -= 4;
  para(doc, p, 'The portion of the sample described below is sent herewith for analysis under Clause (b) of Sub Section (1) of Section 14 and Clauses (b) and (c) of Sub Section (2) of Section 15 of the Seeds Act, 1966.');
  richPara(doc, p, [{ text: 'The portion of the sample has been marked by me with the following mark.', bold: true }]);
  details(doc, p, [
    ['1. Serial No. of the sample', r.serialNo],
    ['2. Code No. of the sample', r.codeNo],
    ['3. Date and place of collection', `${fmtDate(r.collectionDate)} - ${r.collectionPlace}`],
    ['4. Nature of article submitted', r.nature],
    ['5. Crop & Variety', `${r.crop} - ${r.variety}`],
    ['6. Lot No. of the sample', r.lotNo],
    ['7. Quantity of sample drawn', r.quantityDrawn],
    ['8. Name and designation of the person who sends the sample', r.fromAddress],
  ]);
  para(doc, p, 'A copy of this memo and specimen impression of the seal used to seal the packet of samples is being sent separately by post.');
  footer(doc, p, r, { compact: true });
}

function stripSeedAddressParts(address: string, parts: Array<string | undefined | null>) {
  const needles = parts.map((part) => String(part || '').trim().toLowerCase()).filter(Boolean);
  if (!needles.length) return address;
  return String(address || '')
    .split(/[\n,]+/)
    .map((segment) => segment.trim())
    .filter((segment) => segment && !needles.some((needle) => segment.toLowerCase().includes(needle)))
    .join(', ');
}

function drawSeedFormVI(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  doc.setFont(PDF_FONT, 'bold');
  doc.setFontSize(PDF_TITLE_SIZE);
  doc.text('FORM VI', 105, p.y, { align: 'center' });
  const formViWidth = doc.getTextWidth('FORM VI');
  doc.line(105 - formViWidth / 2, p.y + 2, 105 + formViWidth / 2, p.y + 2);
  p.y += 8;
  doc.setFontSize(PDF_SUBTITLE_SIZE);
  doc.text('FORM OF NOTICE', 105, p.y, { align: 'center' });
  const textWidth = doc.getTextWidth('FORM OF NOTICE');
  doc.line(105 - textWidth / 2, p.y + 2, 105 + textWidth / 2, p.y + 2);
  p.y += 18;

  doc.setFont(PDF_FONT, 'bold');
  doc.setFontSize(PDF_BODY_SIZE);
  doc.text('To:', 20, p.y);
  p.y += 7;
  const districtWithPin = r.districtWithPinCode ? `${r.districtWithPinCode}` : `${r.district}`;
  const mandalWithText = r.mandal ? `${r.mandal} Mandal` : '';
  const dealerAddr = stripSeedAddressParts(r.dealerAddress, [r.mandal, r.district]);
  // Skip r.place if it's the same as mandal value (without Mandal suffix) to avoid duplication
  const shouldIncludePlace = r.place && r.place !== r.mandal;
  const addressLines = [r.dealerName, dealerAddr, ...(shouldIncludePlace ? [r.place] : []), mandalWithText, districtWithPin].filter(Boolean);
  
  // Add punctuation: commas to all lines except last, full stop to last line
  const formattedLines = addressLines.map((line, index) => {
    if (index === addressLines.length - 1) {
      // Last line: add full stop if not already ending with . or ,
      return line.endsWith('.') || line.endsWith(',') ? line : `${line}.`;
    } else {
      // Other lines: add comma if not already ending with , or .
      return line.endsWith(',') || line.endsWith('.') ? line : `${line},`;
    }
  });
  
  const dealerAddress = formattedLines.join('\n');
  doc.text(doc.splitTextToSize(dealerAddress || '.......................................................', 170), 20, p.y);
  doc.setFont(PDF_FONT, 'normal');
  p.y += Math.max(24, doc.splitTextToSize(dealerAddress || '', 170).length * 6 + 8);

  const notice =
    'I hereby give you the notice of my intension to draw sample of Seed from the Stocks available at the above mentioned premises for the purpose of tests or analysis.';
  p.y += 8;
  doc.setFont(PDF_FONT, 'normal');
  // Increase line spacing to 1.5 for notice paragraph
  const originalLineHeightFactor = doc.getLineHeightFactor() || 1.15;
  doc.setLineHeightFactor(1.5);
  doc.text(doc.splitTextToSize(notice, 170), 28, p.y);
  doc.setLineHeightFactor(originalLineHeightFactor);
  // Adjust height calculation for increased line spacing
  const noticeLines = doc.splitTextToSize(notice, 170);
  p.y += noticeLines.length * 7 * 1.5 + 8;

  doc.setFont(PDF_FONT, 'bold');
  doc.text('Date :', 20, p.y);
  const viDateLabelWidth = doc.getTextWidth('Date :');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(fmtDate(r.date) || '____ / ____ / ______', 20 + viDateLabelWidth + 2, p.y);
  signatureRight(doc, Math.min(p.y + 16, 246), seedSignatureLines(r.designation));
}

function drawSeedFormI(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  
  // Title
  doc.setFont(PDF_FONT, 'bold');
  doc.setFontSize(PDF_TITLE_SIZE);
  doc.text('APPENDIX - A', 105, p.y, { align: 'center' });
  p.y += 8;
  doc.text('FORM I', 105, p.y, { align: 'center' });
  p.y += 8;
  doc.setFontSize(PDF_SUBTITLE_SIZE);
  doc.text('NOTICE OF INTENTION TO HAVE SAMPLE ANALYSED', 105, p.y, { align: 'center' });
  const subtitleWidth = doc.getTextWidth('NOTICE OF INTENTION TO HAVE SAMPLE ANALYSED');
  doc.line(105 - subtitleWidth / 2, p.y + 2, 105 + subtitleWidth / 2, p.y + 2);
  p.y += 10;
  doc.setFontSize(PDF_BODY_SIZE);
  doc.setFont(PDF_FONT, 'italic');
  doc.text('(See Rule 7)', 105, p.y, { align: 'center' });
  doc.setFont(PDF_FONT, 'normal');
  p.y += 12;
  
  // To section
  doc.setFont(PDF_FONT, 'bold');
  doc.text('To:', 20, p.y);
  p.y += 7;
  const districtWithPin = r.districtWithPinCode ? `${r.districtWithPinCode}` : `${r.district}`;
  const mandalWithText = r.mandal ? `${r.mandal} Mandal` : '';
  const dealerAddr = stripSeedAddressParts(r.dealerAddress, [r.mandal, r.district]);
  const shouldIncludePlace = r.place && r.place !== r.mandal;
  const addressLines = [r.dealerName, dealerAddr, ...(shouldIncludePlace ? [r.place] : []), mandalWithText, districtWithPin].filter(Boolean);
  const formattedLines = addressLines.map((line, index) => {
    if (index === addressLines.length - 1) {
      return line.endsWith('.') || line.endsWith(',') ? line : `${line}.`;
    } else {
      return line.endsWith(',') || line.endsWith('.') ? line : `${line},`;
    }
  });
  const dealerAddress = formattedLines.join('\n');
  doc.text(doc.splitTextToSize(dealerAddress || '.......................................................', 170), 20, p.y);
  p.y += Math.max(6, doc.splitTextToSize(dealerAddress || '', 170).length * 6 + 2);
  
  // Body text as single paragraph
  richPara(doc, p, [
    { text: 'Take notice that it is intended to have analyzed the sample of ' },
    { text: 'Hybrid Bt. Cotton Seed', bold: true },
    { text: ' ' },
    { text: 'Produced & Packed by: ' },
    { text: r.producedPackedBy || '_____________________________________________', bold: true },
    { text: ' and Marketed by: ' },
    { text: r.sourceOfSupply || '_____________________________________________.', bold: true },
  ]);
  p.y += 6;
  
  // Fields
  details(doc, p, [
    ['1. Kind / Variety', r.variety],
    ['2. Lot No.', r.lotNo],
    ['3. BT Protein', r.crop === 'Cotton' ? 'Cry1Ac & Cry2Ab Genes' : ''],
  ]);
  
  // Which has been taken today
  doc.setFont(PDF_FONT, 'normal');
  p.y += 2;
  richPara(doc, p, [
    { text: 'Which has been taken today on, ' },
    { text: fmtDate(r.collectionDate) || '____________________________', bold: true },
  ]);
  p.y += 2;
  
  // Place
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Place:', 20, p.y);
  doc.setFont(PDF_FONT, 'normal');
  doc.text(r.place || '____________________________', 35, p.y);
  p.y += 5;
  
  // Date
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Date:', 20, p.y);
  doc.setFont(PDF_FONT, 'normal');
  doc.text(fmtDate(r.date) || '____________________________', 35, p.y);
  p.y += 5;
  
  // Signature
  signatureRight(doc, p.y, seedSignatureLines(r.designation, 'Seed Inspector &'));
}

function drawSeedFormVIII(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  const resolvedMandalName = effectiveLocationValue(r.mandal, r.manualMandal) || r.mandal;
  const mandalLabel = resolvedMandalName ? `${resolvedMandalName} Mandal` : '';
  const placeIsMandal = r.place && (r.place === r.mandal || r.place === resolvedMandalName);
  title(doc, p, 'FORM VIII', '', 'DETAILS OF SAMPLES TAKEN');
  richPara(doc, p, [
    { text: 'I have this day ' },
    { text: fmtDate(r.collectionDate) || '____ / ____ / ______', bold: true },
    { text: ' taken from the premises of M/s ' },
    { text: r.dealerName || '________________', bold: true },
    { text: ', situated at ' },
    { text: blank([stripSeedAddressParts(r.dealerAddress, [resolvedMandalName, r.mandal, r.district]), ...(placeIsMandal ? [] : [r.place]), mandalLabel, r.districtWithPinCode || r.district].filter(Boolean).join(', ')), bold: true },
    { text: ' Samples of Seeds specified below to have same tested / Analyzed by Seed Analyst.' },
  ]);
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Date:', 28, p.y);
  const viiiDateLabelWidth = doc.getTextWidth('Date:');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(fmtDate(r.date) || '__________', 28 + viiiDateLabelWidth + 2, p.y);
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Seed Inspector', 176, p.y, { align: 'right' });
  doc.setFont(PDF_FONT, 'normal');
  p.y += 16;
  details(doc, p, [
    ['1. Serial No. of the sample', r.serialNo],
    ['2. Code No. of the sample', r.codeNo],
    ['3. Date of collection', fmtDate(r.collectionDate)],
    ['4. Place of collection', r.collectionPlace],
    ['5. Nature of article submitted', r.nature],
    ['6. Lot No. of the sample', r.lotNo],
    ['7. Quantity of sample drawn', r.quantityDrawn],
    ['8. Crop', r.crop],
    ['9. Variety', r.variety],
    ['10. Class of Seed', r.seedClass],
    ['11. Date of Packing', fmtDate(r.packingDate)],
    ['12. Stock Position', r.quantityInLot],
    ['13. Source of Supply', r.sourceOfSupply],
  ], 78);
  field(doc, p, 'Whether Cost of Sample Demanded?', r.costDemanded, 78);
  field(doc, p, 'Whether Cost Paid', r.costPaid, 78);
  const signatureY = Math.min(Math.max(p.y + 8, 224), 242);
  doc.setFont(PDF_FONT, 'bold');
  ['Signature of the party / Dealer', 'from whose premises samples taken', 'and payment made'].forEach((line, i) => {
    doc.text(line, 20, signatureY + i * 5);
  });
  signatureRight(doc, signatureY, seedSignatureLines(r.designation));
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Place:', 20, signatureY + 24);
  const placeLabelWidth = doc.getTextWidth('Place:');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(r.place || '__________', 20 + placeLabelWidth + 2, signatureY + 24);
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Date:', 20, signatureY + 29);
  const dateLabelWidth = doc.getTextWidth('Date:');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(fmtDate(r.date) || '__________', 20 + dateLabelWidth + 2, signatureY + 29);
}

async function drawInfoSlips(doc: any, form: any, addPageBefore: any) {
  const r = resolveSeedValues(form);
  const tests = r.crop === 'Cotton' ? ['Purity, Moisture & Germination Test', 'BT Protein Test'] : [r.testRequired];
  for (const [index, test] of tests.entries()) {
    if (addPageBefore || index > 0) {
      doc.addPage();
    }
    await drawWatermark(doc);
    drawInformationSlip(doc, {
      ...form,
      testRequired: test,
      testRequiredOther: '',
      quantityDrawn: cottonSlipQuantity(r.crop, test) || form.quantityDrawn,
      quantityInLot: form.quantityInLot,
    });
  }
}

function drawInformationSlip(doc: any, form: any) {
  const r = resolveSeedValues(form);
  const p = page(doc);
  title(doc, p, 'INFORMATION TO ACCOMPANY THE SAMPLE', '', '');
  p.y += 4;
  details(doc, p, [
    ['1. Date of sampling', fmtDate(r.collectionDate)],
    ["2. Sender's name", r.officerName],
    ['3. Sender address', r.senderAddress],
    ['4. Name of the Crop', r.crop],
    ['5. Name of the Variety', r.variety],
    ['6. Origin / Class of seed', r.seedClass],
    ['7. Lot No. of Sample', r.lotNo],
    ['8. Code No. of Sample', r.codeNo],
    ['9. Quantity of sample in lot', r.quantityInLot],
    ['10. Kind of test required', r.testRequired],
    ['11. Remarks', r.remarks],
  ]);
  signatureRight(doc, Math.min(p.y + 16, 252), seedSignatureLines(r.designation));
}

function page(doc: any) {
  doc.setFont(PDF_FONT, 'normal');
  doc.setFontSize(PDF_BODY_SIZE);
  return { y: 20, margin: 20, width: 170 };
}

function title(doc: any, p: any, heading: any, subheading: any, titleText: any) {
  doc.setFont(PDF_FONT, 'bold');
  doc.setFontSize(PDF_TITLE_SIZE);
  doc.text(heading, 105, p.y, { align: 'center' });
  const headingWidth = doc.getTextWidth(heading);
  doc.line(105 - headingWidth / 2, p.y + 2, 105 + headingWidth / 2, p.y + 2);
  p.y += 8;
  if (subheading) {
    doc.setFontSize(PDF_BODY_SIZE);
    doc.text(subheading, 105, p.y, { align: 'center' });
    p.y += 8;
  }
  if (titleText) {
    doc.setFontSize(PDF_SUBTITLE_SIZE);
    doc.text(titleText, 105, p.y, { align: 'center' });
    const textWidth = doc.getTextWidth(titleText);
    doc.line(105 - textWidth / 2, p.y + 2, 105 + textWidth / 2, p.y + 2);
    p.y += 14;
  } else {
    p.y += 6;
  }
  doc.setFont(PDF_FONT, 'normal');
  doc.setFontSize(PDF_BODY_SIZE);
}

function formatAddressWithCommas(address: any) {
  if (!address || !address.trim()) return address;
  const lines = address.split('\n').filter((line: any) => line.trim());
  const formatted = lines.map((line: any, index: any) => {
    if (index === lines.length - 1) {
      return line.trim() + '.';
    }
    return line.trim() + ',';
  });
  return formatted.join('\n');
}

function drawFromTo(doc: any, p: any, r: any) {
  doc.setFont(PDF_FONT, 'bold');
  doc.text('From:', 20, p.y);
  doc.text('To:', 128, p.y);
  const formattedFromAddress = formatAddressWithCommas(r.fromAddress || '________________');
  doc.text(doc.splitTextToSize(formattedFromAddress, 78), 20, p.y + 7);
  doc.text(doc.splitTextToSize(r.labAddress || '________________', 78), 128, p.y + 7);
  doc.setFont(PDF_FONT, 'normal');
  p.y += 44;
}

function details(doc: any, p: any, rows: any, labelWidth = 82) {
  rows.forEach(([label, value]: any) => field(doc, p, label, value, labelWidth));
}

function field(doc: any, p: any, label: any, value: any, labelWidth = 82) {
  const x = p.margin;
  const valueX = x + labelWidth + 4;
  const width = 190 - valueX;
  const labelLines = doc.splitTextToSize(label, labelWidth);
  const valueLines = doc.splitTextToSize(blank(value), width);
  const lineHeight = 7;
  const height = Math.max(labelLines.length, valueLines.length) * lineHeight + 2;
  if (p.y + height > 250) {
    doc.addPage();
    p.y = 20;
  }
  doc.setFont(PDF_FONT, 'normal');
  
  // Apply hanging indent for wrapped label lines
  if (labelLines.length > 1) {
    // Draw first line at original position
    doc.text(labelLines[0], x, p.y);
    // Calculate indent based on first space after the number prefix (e.g., "8. ")
    const firstSpaceMatch = labelLines[0].match(/^\d+\.\s+/);
    const indentWidth = firstSpaceMatch ? doc.getTextWidth(firstSpaceMatch[0]) : 8;
    // Draw subsequent lines with hanging indent
    for (let i = 1; i < labelLines.length; i++) {
      doc.text(labelLines[i], x + indentWidth, p.y + i * lineHeight);
    }
  } else {
    doc.text(labelLines, x, p.y);
  }
  
  doc.text(':', x + labelWidth, p.y);
  doc.text(valueLines, valueX, p.y);
  p.y += height;
}

function para(doc: any, p: any, value: any) {
  const lines = doc.splitTextToSize(value, p.width);
  doc.setFont(PDF_FONT, 'normal');
  doc.text(lines, 20, p.y);
  p.y += lines.length * 7 + 4;
}

function richPara(doc: any, p: any, segments: any) {
  const xStart = 20;
  const maxX = xStart + p.width;
  const lineHeight = 7;
  let x = xStart;
  let y = p.y;

  segments.forEach((segment: any) => {
    const parts = String(segment.text || '').split(/(\s+)/).filter((part) => part.length > 0);
    doc.setFont(PDF_FONT, segment.bold ? 'bold' : 'normal');

    parts.forEach((part) => {
      const width = doc.getTextWidth(part);
      if (!/^\s+$/.test(part) && x + width > maxX) {
        y += lineHeight;
        x = xStart;
      }
      doc.text(part, x, y);
      x += width;
    });
  });

  doc.setFont(PDF_FONT, 'normal');
  p.y = y + lineHeight + 4;
}

function footer(doc: any, p: any, r: any, options: any = {}) {
  const y = options.compact ? Math.min(Math.max(p.y + 10, 224), 246) : 250;
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Place:', 24, y);
  const placeLabelWidth = doc.getTextWidth('Place:');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(r.place || '__________', 24 + placeLabelWidth + 2, y);
  doc.setFont(PDF_FONT, 'bold');
  doc.text('Date:', 24, y + 5);
  const dateLabelWidth = doc.getTextWidth('Date:');
  doc.setFont(PDF_FONT, 'normal');
  doc.text(fmtDate(r.date) || '__________', 24 + dateLabelWidth + 2, y + 5);
  signatureRight(doc, y, seedSignatureLines(r.designation));
}

function seedSignatureLines(designation: any, firstLine = 'Seed Inspector/') {
  return [firstLine, isAssistantDirectorOfAgriculture(designation) ? statutoryDesignationDisplay(designation) : 'Mandal Agriculture Officer'];
}

function signatureRight(doc: any, y: any, label: any) {
  doc.setFont(PDF_FONT, 'bold');
  const labelLines = Array.isArray(label) ? label : [label];
  const lines = [...labelLines];
  lines.forEach((line, i) => {
    doc.text(line, 162, y + (i + 1) * 5, { align: 'center' });
  });
  doc.setFont(PDF_FONT, 'normal');
}

function fmtDate(value: any) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function blank(value: any) {
  return String(value || '').trim() || '________________';
}

function cottonSlipQuantity(crop: any, test: any) {
  if (crop !== 'Cotton') return '';
  if (test === 'BT Protein Test') return '25 grams * 3';
  if (test === 'Purity, Moisture & Germination Test') return '250 grams * 3';
  return '';
}

async function drawWatermark(doc: any) {
  try {
    const response = await fetch('/images/telangana-govt_emblem.webp');
    const blob = await response.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const dataUrl = reader.result;
        
        // Large watermark size to show complete emblem (increased by 50% total)
        const watermarkWidth = 156;
        const watermarkHeight = 104; // Maintain aspect ratio (3:2)
        
        // Center the watermark on the page with proper margins
        const watermarkX = (210 - watermarkWidth) / 2;
        const watermarkY = (297 - watermarkHeight) / 2;
        
        // Try to set opacity using GState if available
        try {
          const gState = doc.GState({ opacity: 0.14 });
          doc.setGState(gState);
        } catch {
          // GState not supported, continue without opacity
        }
        
        // Draw watermark
        doc.addImage(dataUrl, 'WEBP', watermarkX, watermarkY, watermarkWidth, watermarkHeight);
        
        // Reset opacity if GState was used
        try {
          doc.setGState(doc.GState({ opacity: 1.0 }));
        } catch {
          // GState not supported, ignore
        }
        
        resolve(null);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error('Error loading watermark image:', error);
  }
}

function openBlankSeedPdfTab() {
  const targetWindow = window.open('', '_blank');
  if (targetWindow) {
    targetWindow.opener = null;
    targetWindow.document.title = 'Preparing PDF...';
    targetWindow.document.body.innerHTML = '<p style="font-family: system-ui; padding: 24px;">Preparing PDF...</p>';
  }
  return targetWindow;
}

function archiveStatusNote(result?: { uploadStatus?: string } | null): string {
  if (!result) return '';
  return result.uploadStatus === 'saved_to_cloud'
    ? ' — saved to Records'
    : ' — saved locally, upload from Records';
}

async function openSeedDocInTab(doc: any, fileName: any, targetWindow: any, metadata?: Record<string, unknown>, shouldArchive = true) {
  const blob = new File([doc.output('blob')], fileName, { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);
  if (targetWindow && !targetWindow.closed) {
    targetWindow.location.href = blobUrl;
  } else {
    window.open(blobUrl, '_blank', 'noopener,noreferrer');
  }
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);

  if (!shouldArchive) return undefined;

  // Auto-archive statutory seed document
  return await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
    filename: fileName,
    documentCategory: 'sample',
    sourceModule: 'seed_statutory',
    fileFormat: 'pdf',
    mimeType: 'application/pdf',
    metadata: {
      type: 'seed_statutory_form',
      ...metadata,
    },
  });
}

async function downloadSeedDoc(doc: any, fileName: any, metadata?: Record<string, unknown>, shouldArchive = true) {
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

  // Auto-archive statutory seed document
  return await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
    filename: fileName,
    documentCategory: 'sample',
    sourceModule: 'seed_statutory',
    fileFormat: 'pdf',
    mimeType: 'application/pdf',
    metadata: {
      type: 'seed_statutory_form',
      ...metadata,
    },
  });
}

function seedFileName(kind: any, form: any) {
  const date = fmtDate(form.date || form.collectionDate).replace(/\//g, '-');
  return `Seed_Form_${kind}_${form.codeNo || 'CodeNo'}_${date || 'Date'}.pdf`;
}

function loadSeedDrafts(key: string = DRAFTS_KEY) {
  try {
    const raw = safeStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function upsertSeedDraft(drafts: any, draft: any) {
  // Use case-insensitive comparison to prevent duplicates
  return [draft, ...drafts.filter((item: any) => item.name.trim().toLowerCase() !== draft.name.trim().toLowerCase())].slice(0, 30);
}

function seedGenerationSnapshot(form: any) {
  const resolved = resolveSeedValues(form);
  return stableSeedString({
    serialNo: resolved.serialNo,
    codeNo: resolved.codeNo,
    collectionDate: resolved.collectionDate,
    collectionPlace: resolved.collectionPlace,
    nature: resolved.nature,
    crop: resolved.crop,
    variety: resolved.variety,
    lotNo: resolved.lotNo,
    quantityDrawn: resolved.quantityDrawn,
    quantityInLot: resolved.quantityInLot,
    seedClass: resolved.seedClass,
    packingDate: resolved.packingDate,
    sourceOfSupply: resolved.sourceOfSupply,
    dealerName: resolved.dealerName,
    dealerAddress: resolved.dealerAddress,
    premisesLocation: resolved.premisesLocation,
    costDemanded: resolved.costDemanded,
    costPaid: resolved.costPaid,
  });
}


function rememberSeedGeneratedData(form: any) {
  try {
    safeStorage.setItem(LAST_GENERATED_KEY, seedGenerationSnapshot(form));
  } catch {
    // Duplicate warning is best-effort only.
  }
}

function stableSeedString(value: any) {
  return JSON.stringify(
    Object.keys(value)
      .sort()
      .reduce((acc: Record<string, string>, key: any) => {
        acc[key] = String(value[key] ?? '').trim();
        return acc;
      }, {})
  );
}


export default SeedForms;

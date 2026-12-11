import { localTodayDate } from '../../../shared/utils/dateUtils';
import React, { useEffect, useState, useRef } from 'react';
import { Eye, FileText, Loader2, RotateCcw, Trash2, X } from 'lucide-react';
import { isCombinationProductFromActiveIngredient, parseCombinationActiveIngredient, normalizeActiveIngredientString } from '../lib/statutoryPesticidePdf';
import { buildPesticideProductDescription } from '../lib/pesticideProductDescription';
import { CoveringLetterExportButton, type CoveringLetterExportFormat } from './CoveringLetterExportButton';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { useCoveringLetterMetadata, COVERING_LETTER_FINANCIAL_YEARS, getDefaultCoveringLetterFinancialYear } from '../hooks/useCoveringLetterMetadata';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { useAuth } from '../../../shared/context/AuthContext';
import { CdaMemoAdminControl } from './CdaMemoAdminControl';
import { OfficerCloudSyncService } from '../../officers-toolkit/services/officerCloudSyncService';
import { OfficerDocumentArchiveService } from '../../officers-toolkit/services/officerDocumentArchiveService';
import { buildSampleProductBadges } from '../services/coveringLetterQueue';
import { validateCoveringLetterQueue, coveringLetterMetadataRefs, missingRequiredFieldRefs, revealField, revealFirstMissingField, type CoveringLetterFieldSpec } from '../lib/statutoryRequiredFields';
const PESTICIDE_COVERING_LETTER_QUEUE_KEY = 'tiryani-pesticide-covering-letter-queue';
const PESTICIDE_COVERING_LETTER_DETAILS_KEY = 'tiryani-pesticide-covering-letter-details';

type PesticideCoveringLetterQueueItem = {
  sampleCode: string;
  tradeName: string;
  technicalName: string;
  activeIngredient: string;
  formulationType: string;
  dateOfSampling: string;
  issuedAt?: string;
};

type PesticideCoveringLetterMetadata = {
  year: string;
  letterNumber: string;
  letterDate: string;
  authorityType: 'DAO' | 'ADA';
  daoMemoNumber: string;
  daoMemoDate: string;
  cdaMemoNumber: string;
  cdaMemoDate: string;
  division: string;
  officePhone: string;
};

type OfficerDetails = {
  officerName: string;
  qualification: string;
  manualQualification: string;
  designation: string;
  mandal: string;
  manualMandal: string;
  manualDivision: string;
  office?: string;
  placeOfCollectionMandal: string;
  manualPlaceOfCollection: string;
  sampleDrawingMandal: string;
  district: string;
  manualDistrict: string;
  pinCode: string;
  phone: string;
};

type PesticideCoveringLetterDetails = {
  financialYear: string;
  letterNumber: string;
  letterDate: string;
  authorityType: 'DAO' | 'ADA';
  memoNumber: string;
  memoDate: string;
  division: string;
  officerPhone: string;
};

const QUEUE_FIELD_SPECS: CoveringLetterFieldSpec[] = [
  { key: 'tradeName', label: 'Trade Name' },
  { anyOf: ['technicalName', 'activeIngredient', 'formulationType'], label: 'Technical Name' },
  { key: 'sampleCode', label: 'Sample Code' },
  { key: 'dateOfSampling', label: 'Date of Sampling' },
];

type PesticideCoveringLetterModalProps = {
  isOpen: boolean;
  onClose: () => void;
  officerDetails?: OfficerDetails;
  coveringLetterDetails?: PesticideCoveringLetterDetails;
  onMetadataChange?: (metadata: PesticideCoveringLetterMetadata) => void;
};


export function PesticideCoveringLetterModal({ isOpen, onClose, officerDetails, coveringLetterDetails, onMetadataChange }: PesticideCoveringLetterModalProps) {
  const { isAdminUser } = useAuth();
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

  const [editedQueue, setEditedQueue] = useState<PesticideCoveringLetterQueueItem[]>([]);
  const [editingTechnicalNames, setEditingTechnicalNames] = useState<Record<number, string>>({});
  const [metadata, setMetadata, cdaActions] = useCoveringLetterMetadata<PesticideCoveringLetterMetadata>(
    PESTICIDE_COVERING_LETTER_DETAILS_KEY,
    coveringLetterDetails,
    isOpen,
    onMetadataChange
  );
  const [message, setMessage] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<number, string>>({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [showPreviewDialog, setShowPreviewDialog] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [sampleToDelete, setSampleToDelete] = useState<number | null>(null);
  const [clearQueueConfirmOpen, setClearQueueConfirmOpen] = useState(false);
  const messageTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const showMessage = (msg: string, duration: number = 3000) => {
    if (messageTimeoutRef.current) {
      clearTimeout(messageTimeoutRef.current);
    }
    setMessage(msg);
    messageTimeoutRef.current = setTimeout(() => {
      setMessage(null);
      messageTimeoutRef.current = null;
    }, duration);
  };

  useEffect(() => {
    if (isOpen) {
      loadQueue();
    }
  }, [isOpen]);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const loadQueue = () => {
    try {
      const savedQueue = JSON.parse(safeStorage.getItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY) || '[]');
      setEditedQueue(savedQueue);
    } catch (error) {
      console.error('Error loading pesticide covering letter queue:', error);
      setEditedQueue([]);
    }
  };

  const validateSampleCodes = () => {
    const errors = validateCoveringLetterQueue(editedQueue, QUEUE_FIELD_SPECS);
    setValidationErrors(errors);
    const firstErrorIndex = Object.keys(errors).map(Number).sort((a, b) => a - b)[0];
    if (firstErrorIndex !== undefined) revealField(`queue-row-${firstErrorIndex}`);
    return Object.keys(errors).length === 0;
  };

  const validateMetadata = () => {
    const missing = missingRequiredFieldRefs(coveringLetterMetadataRefs(metadata));
    if (missing.length) {
      showMessage(`Please fill the required letter details before previewing or downloading: ${missing.map((ref) => ref.label).join(', ')}.`);
      revealFirstMissingField(missing);
      return false;
    }
    return true;
  };

  const handleSampleCodeChange = (index: number, value: string) => {
    const updatedQueue = [...editedQueue];
    updatedQueue[index] = { ...updatedQueue[index], sampleCode: value };
    setEditedQueue(updatedQueue);
    safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
    
    if (validationErrors[index]) {
      const newErrors = { ...validationErrors };
      delete newErrors[index];
      setValidationErrors(newErrors);
    }
  };

  const handleTradeNameChange = (index: number, value: string) => {
    const updatedQueue = [...editedQueue];
    updatedQueue[index] = { ...updatedQueue[index], tradeName: value };
    setEditedQueue(updatedQueue);
    safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
  };

  const handleTechnicalNameChange = (index: number, value: string) => {
    setEditingTechnicalNames(prev => ({ ...prev, [index]: value }));
    const updatedQueue = [...editedQueue];
    updatedQueue[index] = parseTechnicalNameInput(value, updatedQueue[index]);
    setEditedQueue(updatedQueue);
    safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
  };

  const handleTechnicalNameFocus = (index: number, item: PesticideCoveringLetterQueueItem) => {
    setEditingTechnicalNames(prev => ({ ...prev, [index]: getTechnicalNameDisplay(item) }));
  };

  const handleTechnicalNameBlur = (index: number) => {
    setEditingTechnicalNames(prev => {
      const next = { ...prev };
      delete next[index];
      return next;
    });
  };

  const isCombinationProduct = (technicalName: string): boolean => {
    return technicalName.includes('+');
  };

  const getTechnicalNameDisplay = (item: PesticideCoveringLetterQueueItem): string => {
    if (isCombinationProduct(item.technicalName)) {
      // For combination products: parse active ingredient and format with % and units
      const normalizedActiveIngredient = normalizeActiveIngredientString(item.activeIngredient);

      // Don't remove formulation codes from combination products - they might be part of the concentration
      // For example, "MANCOZEB 63% EC" should keep EC as part of the concentration
      const parsed = parseCombinationActiveIngredient(normalizedActiveIngredient);

      const parts = parsed.map(parsedItem => {
        // Remove any % signs from the name (should not be there)
        const name = parsedItem.name?.replace(/%/g, '').trim() || '';
        let conc = parsedItem.concentration?.trim() || '';

        // Normalize concentration to handle units before %
        // Move units that appear before the number to after the %
        conc = conc.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');

        // Don't remove formulation codes from concentration - keep them as part of the concentration
        // Only fix % formatting
        let finalConc = conc;
        finalConc = finalConc.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
        finalConc = finalConc.replace(/%$/g, '');

        // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
        finalConc = finalConc.replace(/%\s*%/g, '%');
        finalConc = finalConc.trim();

        // Add % after numeric value if not present (no space between number and %)
        const numericMatch = finalConc.match(/^(\d+(?:\.\d+)?)/);
        if (numericMatch) {
          const numeric = numericMatch[1];
          // Check if % is already present after the number
          if (!finalConc.match(new RegExp(`^${numeric}%`))) {
            // Insert % right after the number without space
            finalConc = finalConc.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
          }
        }

        // Ensure unit appears after % if present
        const unitMatch = finalConc.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
        if (unitMatch) {
          const [, numeric, , unit] = unitMatch;
          finalConc = `${numeric}% ${unit}`;
        }

        const part = name && finalConc ? `${name} ${finalConc}` : (name || finalConc);
        return part;
      }).filter(part => part && part.trim() !== '');

      const activeIngredientDisplay = parts.join(' + ');

      // Check if formulation type is already present to avoid duplicates
      if (item.formulationType) {
        const formulationUpper = item.formulationType.toUpperCase();
        const hasFormulation = activeIngredientDisplay.toUpperCase().includes(formulationUpper);
        if (hasFormulation) {
          return activeIngredientDisplay;
        }
      }

      return `${activeIngredientDisplay}${item.formulationType ? ` ${item.formulationType}` : ''}`;
    }
    if (isCombinationProductFromActiveIngredient(item.activeIngredient)) {
      return item.technicalName;
    }
    // For single products: apply same % and unit formatting logic
    let active = item.activeIngredient || '';
    const formulation = item.formulationType || '';

    // Normalize concentration to handle units before %
    // Move units that appear before the number to after the %
    if (active) {
      active = active.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');
    }

    // Don't remove formulation codes from active ingredient - keep them as part of the concentration

    // Fix single active ingredient formatting
    if (active) {
      active = active.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
      active = active.replace(/%$/g, '');

      // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
      active = active.replace(/%\s*%/g, '%');

      // Add % after numeric value if not present (no space between number and %)
      const numericMatch = active.match(/^(\d+(?:\.\d+)?)/);
      if (numericMatch) {
        const numeric = numericMatch[1];
        // Check if % is already present after the number
        if (!active.match(new RegExp(`^${numeric}%`))) {
          // Insert % right after the number without space
          active = active.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
        }
      }

      const unitMatch = active.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
      if (unitMatch) {
        const [, numeric, , unit] = unitMatch;
        active = `${numeric}% ${unit}`;
      }
    }

    // Use intelligent deduplication
    // Ensure active ingredient is properly formatted before passing to deduplication
    const formattedActive = active.replace(/%\s*%/g, '%').trim();
    // For single products, use technicalName as tradeName if tradeName is empty
    const tradeNameForDisplay = item.tradeName || item.technicalName || '';
    const deduplicated = buildPesticideProductDescription(
      tradeNameForDisplay,
      formattedActive,
      formulation
    );
    if (deduplicated) return deduplicated;

    // Fallback to existing combined format
    // Use technicalName as tradeName if tradeName is empty
    const tradeNameForFallback = item.tradeName || item.technicalName || '';
    return `${tradeNameForFallback}${active ? ` ${active}` : ''}${formulation ? ` ${formulation}` : ''}`;
  };

  const parseTechnicalNameInput = (value: string, currentItem: PesticideCoveringLetterQueueItem): PesticideCoveringLetterQueueItem => {
    if (isCombinationProduct(currentItem.technicalName)) {
      // For combination products, parse the input back to activeIngredient and formulationType
      // Format: "Ingredient1 % + Ingredient2 % Formulation"
      const match = value.match(/^(.+?)\s+([A-Z]+)$/);
      if (match) {
        return {
          ...currentItem,
          activeIngredient: match[1],
          formulationType: match[2]
        };
      }
      return {
        ...currentItem,
        activeIngredient: value,
        formulationType: ''
      };
    }
    // For single products, keep existing behavior - update technicalName field
    // Also update tradeName if it's empty to match technicalName
    return {
      ...currentItem,
      technicalName: value,
      tradeName: currentItem.tradeName || value
    };
  };

  const handleDateChange = (index: number, value: string) => {
    const updatedQueue = [...editedQueue];
    updatedQueue[index] = { ...updatedQueue[index], dateOfSampling: value };
    setEditedQueue(updatedQueue);
    safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
  };

  const handleDeleteSample = (index: number) => {
    setSampleToDelete(index);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteSample = () => {
    if (sampleToDelete !== null) {
      setEditingTechnicalNames({});
      const removed = editedQueue[sampleToDelete];
      const removedCode = String(removed?.sampleCode || '').trim();
      const updatedQueue = editedQueue.filter((_, i) => i !== sampleToDelete);
      setEditedQueue(updatedQueue);
      safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
      if (removedCode) void OfficerCloudSyncService.deleteSampleMemoRecord('pesticide', removedCode);

      if (validationErrors[sampleToDelete]) {
        const newErrors = { ...validationErrors };
        delete newErrors[sampleToDelete];
        setValidationErrors(newErrors);
      }
      setSampleToDelete(null);
    }
    setDeleteConfirmOpen(false);
  };

  const handleAddManually = () => {
    const newItem: PesticideCoveringLetterQueueItem = {
      sampleCode: '',
      tradeName: '',
      technicalName: '',
      activeIngredient: '',
      formulationType: '',
      dateOfSampling: localTodayDate(),
    };
    const updatedQueue = [...editedQueue, newItem];
    setEditedQueue(updatedQueue);
    safeStorage.setItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY, JSON.stringify(updatedQueue));
  };

  const handleClearQueue = () => {
    setClearQueueConfirmOpen(true);
  };

  const confirmClearQueue = () => {
    editedQueue.forEach((s) => {
      const code = String(s.sampleCode || '').trim();
      if (code) void OfficerCloudSyncService.deleteSampleMemoRecord('pesticide', code);
    });
    setEditedQueue([]);
    setEditingTechnicalNames({});
    setValidationErrors({});
    safeStorage.removeItem(PESTICIDE_COVERING_LETTER_QUEUE_KEY);
    showMessage('Queue cleared successfully.');
    setClearQueueConfirmOpen(false);
  };

  const handlePreview = async () => {
    if (editedQueue.length === 0) {
      showMessage('Please add at least one sample to the queue.');
      return;
    }

    setIsGenerating(true);
    
    try {
      const { generatePesticideCoveringLetterPdf } = await import('../lib/pesticideCoveringLetterPdf');
      const doc = await generatePesticideCoveringLetterPdf(editedQueue, metadata, officerDetails, watermarkEnabled);
      
      if (isMobile) {
        const pdfBlob = doc.output('blob');
        const pdfUrl = URL.createObjectURL(pdfBlob);
        window.open(pdfUrl, '_blank');
        window.setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);
      } else {
        const pdfData = doc.output('datauristring');
        setPreviewPdfUrl(pdfData);
        setShowPreviewDialog(true);
      }
      
      showMessage('Preview generated successfully.');
    } catch (error) {
      console.error('Error generating preview:', error);
      showMessage('Error generating preview. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = async (format: CoveringLetterExportFormat = 'pdf') => {
    if (!validateSampleCodes()) {
      showMessage('Please fix validation errors before downloading.');
      return;
    }

    if (!validateMetadata()) {
      return;
    }

    if (editedQueue.length === 0) {
      showMessage('Please add at least one sample to the queue.');
      return;
    }

    setIsGenerating(true);
    
    try {
      const { generatePesticideCoveringLetterPdf } = await import('../lib/pesticideCoveringLetterPdf');
      const wordRecorder = format === 'word' ? (await import('../lib/coveringLetterDocx')).createCoveringLetterRecorder() : null;
      const doc = await generatePesticideCoveringLetterPdf(editedQueue, metadata, officerDetails, watermarkEnabled, wordRecorder?.attach);
      
      const fileName = `Pesticide_Covering_Letter_${metadata.letterNumber || 'Draft'}.pdf`;
      if (wordRecorder) {
        const { downloadBlob } = await import('../lib/coveringLetterDocx');
        const docxBlob = await wordRecorder.buildDocx();
        const docxName = fileName.replace(/\.pdf$/, '.docx');
        downloadBlob(docxBlob, docxName);

        await OfficerDocumentArchiveService.archiveGeneratedDocument(docxBlob, {
          filename: docxName,
          documentCategory: 'sample',
          documentNumber: metadata.letterNumber || undefined,
          documentDate: metadata.letterDate || localTodayDate(),
          sourceModule: 'pesticide_covering_letter',
          fileFormat: 'docx',
          metadata: { metadata, officerDetails, commodity: 'pesticide', sampleProducts: buildSampleProductBadges('pesticide', editedQueue) },
        });
      } else {
        doc.save(fileName);

        await OfficerDocumentArchiveService.archiveGeneratedDocument(doc.output('blob'), {
          filename: fileName,
          documentCategory: 'sample',
          documentNumber: metadata.letterNumber || undefined,
          documentDate: metadata.letterDate || localTodayDate(),
          sourceModule: 'pesticide_covering_letter',
          fileFormat: 'pdf',
          metadata: { metadata, officerDetails, commodity: 'pesticide', sampleProducts: buildSampleProductBadges('pesticide', editedQueue) },
        });
      }
      
      showMessage('Covering letter downloaded successfully.');
    } catch (error) {
      console.error('Error downloading PDF:', error);
      showMessage('Error downloading PDF. Please try again.');
    } finally {
      setIsGenerating(false);
    }
  };

  const closePreviewDialog = () => {
    setShowPreviewDialog(false);
    setPreviewPdfUrl(null);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4">
      <div role="dialog" aria-modal="true" className="flex max-h-[94vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
        <header className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-emerald-800/30 bg-gradient-to-r from-emerald-700 via-emerald-800 to-teal-900 px-6 py-4 text-white">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white shadow-lg ring-1 ring-white/25 backdrop-blur-xs">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-[var(--font-heading)] text-lg font-black tracking-tight text-white">Covering Letter Generation</h2>
              <p className="text-sm text-white/80">Review and edit sample details before generating</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex shrink-0 items-center justify-center rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
          >
            Close
          </button>
        </header>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 sm:p-6">
            {message && (
              <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 sm:px-4 sm:py-2 text-sm font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                {message}
              </div>
            )}

            <div className="mb-4 rounded-xl border border-purple-200 bg-purple-50/50 p-3 sm:p-4 shadow-sm dark:border-purple-800/50 dark:bg-purple-950/30">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-[var(--font-heading)] text-sm font-black tracking-wide text-purple-700 dark:text-purple-300">LETTER DETAILS</h3>
                <button
                  type="button"
                  onClick={() => {
                    setMetadata({
                      year: getDefaultCoveringLetterFinancialYear(),
                      letterNumber: '',
                      letterDate: localTodayDate(),
                      authorityType: 'DAO',
                      daoMemoNumber: '',
                      daoMemoDate: '',
                      cdaMemoNumber: metadata.cdaMemoNumber,
                      cdaMemoDate: metadata.cdaMemoDate,
                      division: '',
                      officePhone: '',
                    });
                    showMessage('Covering letter details reset successfully.');
                  }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-purple-200 text-purple-400 hover:bg-purple-50 hover:text-purple-600 dark:border-purple-800 dark:text-purple-400 dark:hover:bg-purple-900/40 dark:hover:text-purple-300"
                  title="Reset Covering Letter Details"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">FINANCIAL YEAR</label>
                  <select
                    value={metadata.year}
                    onChange={(e) => setMetadata({ ...metadata, year: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:ring-purple-500/40"
                  >
                    {((COVERING_LETTER_FINANCIAL_YEARS as readonly string[]).includes(metadata.year)
                      ? COVERING_LETTER_FINANCIAL_YEARS
                      : [metadata.year, ...COVERING_LETTER_FINANCIAL_YEARS].filter(Boolean)
                    ).map((fy) => (
                      <option key={fy} value={fy}>
                        {fy}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">LETTER NUMBER</label>
                  <input
                    type="text"
                    data-field-key="letterNumber"
                    value={metadata.letterNumber}
                    onChange={(e) => setMetadata({ ...metadata, letterNumber: e.target.value })}
                    placeholder={`e.g. 01/MAO/TRN/PEST/${metadata.year || '2026-27'}`}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 placeholder:text-[13px] placeholder:font-medium dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">LETTER DATE</label>
                    {metadata.letterDate ? (
                      <DateClearButton onClick={() => setMetadata({ ...metadata, letterDate: '' })} />
                    ) : null}
                  </div>
                  <input
                    type="date"
                    data-field-key="letterDate"
                    value={metadata.letterDate}
                    onChange={(e) => setMetadata({ ...metadata, letterDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    DAO MEMO NO.
                  </label>
                  <input
                    type="text"
                    data-field-key="daoMemoNumber"
                    value={metadata.daoMemoNumber}
                    onChange={(e) => setMetadata({ ...metadata, daoMemoNumber: e.target.value })}
                    placeholder={`e.g. C4/28/PP/${metadata.year || '2026-27'}`}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 placeholder:text-[13px] placeholder:font-medium dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">MEMO DATE</label>
                    {metadata.daoMemoDate ? (
                      <DateClearButton onClick={() => setMetadata({ ...metadata, daoMemoDate: '' })} />
                    ) : null}
                  </div>
                  <input
                    type="date"
                    data-field-key="daoMemoDate"
                    value={metadata.daoMemoDate}
                    onChange={(e) => setMetadata({ ...metadata, daoMemoDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
                {isAdminUser && (
                  <CdaMemoAdminControl
                    cdaMemoNumber={metadata.cdaMemoNumber}
                    cdaMemoDate={metadata.cdaMemoDate}
                    onSave={cdaActions.saveCdaMemo}
                    onDelete={cdaActions.deleteCdaMemo}
                  />
                )}
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">OFFICER PHONE NO.</label>
                  <input
                    type="text"
                    value={metadata.officePhone}
                    onChange={(e) => setMetadata({ ...metadata, officePhone: e.target.value })}
                    placeholder="Enter Mobile Number"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-xl shadow-sm border border-amber-200 bg-amber-50/50 p-2 sm:p-6 dark:border-amber-800/50 dark:bg-amber-950/30">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-[var(--font-heading)] text-sm font-black tracking-wide text-amber-700 dark:text-amber-300">SAMPLE QUEUE</h3>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleAddManually}
                    className="inline-flex items-center gap-2 bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 rounded-lg"
                  >
                    <span className="text-xs">+</span> Add
                  </button>
                  <button
                    type="button"
                    onClick={handleClearQueue}
                    disabled={editedQueue.length === 0}
                    className="inline-flex items-center gap-2 bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear Queue
                  </button>
                </div>
              </div>

              {editedQueue.length === 0 ? (
                <div className="text-center py-8 text-slate-500 text-sm dark:text-slate-400">
                  No samples in queue. Click "Add Sample" to begin.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">S.No</th>
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Trade Name</th>
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Technical Name</th>
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Code No. of Sample</th>
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Date of Sampling</th>
                        <th className="px-2 py-2 text-left text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editedQueue.map((item, index) => (
                        <tr key={index} data-field-key={`queue-row-${index}`} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-2 py-2 text-center font-bold text-slate-700 dark:text-slate-300">{index + 1}</td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={item.tradeName}
                              onChange={(e) => handleTradeNameChange(index, e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs placeholder:text-[10px] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                              placeholder="Trade Name"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={editingTechnicalNames[index] ?? getTechnicalNameDisplay(item)}
                              onFocus={() => handleTechnicalNameFocus(index, item)}
                              onBlur={() => handleTechnicalNameBlur(index)}
                              onChange={(e) => handleTechnicalNameChange(index, e.target.value)}
                              className="w-full rounded border border-slate-300 px-2 py-1 text-xs placeholder:text-[10px] dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                              placeholder="Technical Name"
                            />
                          </td>
                          <td className="px-2 py-2">
                            <input
                              type="text"
                              value={item.sampleCode}
                              onChange={(e) => handleSampleCodeChange(index, e.target.value)}
                              className={`w-full rounded border px-2 py-1 text-xs placeholder:text-[10px] ${validationErrors[index] ? 'border-red-500 bg-red-50 dark:border-red-700 dark:bg-red-950/40' : 'border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100'}`}
                              placeholder="Sample Code"
                            />
                            {validationErrors[index] && (
                              <p className="mt-1 text-[10px] text-red-600 dark:text-red-400">{validationErrors[index]}</p>
                            )}
                          </td>
                          <td className="px-2 py-2">
                            <div className="flex items-center gap-1">
                                <input
                                  type="date"
                                  value={item.dateOfSampling}
                                  onChange={(e) => handleDateChange(index, e.target.value)}
                                  className="w-full px-1.5 py-1 border border-gray-300 rounded-md text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100"
                                />
                                {item.dateOfSampling ? (
                                  <DateClearButton onClick={() => handleDateChange(index, '')} />
                                ) : null}
                              </div>
                          </td>
                          <td className="px-2 py-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteSample(index)}
                              className="text-red-600 hover:text-red-800 dark:text-red-400 dark:hover:text-red-300"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>

        <footer className="flex shrink-0 flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-t border-gray-200 bg-gray-50 px-4 py-4 sm:px-6 sm:py-4 dark:border-slate-700 dark:bg-slate-800/60">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
            </div>
            <div className="flex flex-row items-center gap-2 sm:gap-3 w-full sm:w-auto">
              <button
                type="button"
                onClick={handlePreview}
                disabled={editedQueue.length === 0 || isGenerating}
                className="inline-flex items-center justify-center gap-2 border border-emerald-200 bg-white px-3 py-2.5 text-sm font-bold text-emerald-700 hover:bg-emerald-50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-white flex-1 sm:w-auto min-w-0 dark:border-emerald-800 dark:bg-slate-800 dark:text-emerald-300 dark:hover:bg-emerald-950/40 dark:disabled:hover:bg-slate-800"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Generating...
                  </>
                ) : (
                  <>
                    <Eye className="w-4 h-4" />
                    Preview
                  </>
                )}
              </button>
              <CoveringLetterExportButton
                onExport={handleDownload}
                disabled={editedQueue.length === 0 || isGenerating}
                isGenerating={isGenerating}
                className="inline-flex items-center justify-center gap-2 bg-emerald-600 px-3 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-emerald-600 flex-1 sm:w-auto min-w-0"
              />
            </div>
        </footer>
      </div>

      {showPreviewDialog && previewPdfUrl && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 p-2 backdrop-blur-sm sm:p-4">
          <div role="dialog" aria-modal="true" className="flex h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            <header className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-700">
              <h3 className="font-[var(--font-heading)] text-sm font-black tracking-tight text-slate-900 dark:text-white">Covering Letter Preview</h3>
              <button
                type="button"
                onClick={closePreviewDialog}
                aria-label="Close preview"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-colors dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <div className="flex min-h-0 flex-1 overflow-hidden">
              <iframe
                src={previewPdfUrl}
                className="h-full w-full"
                title="PDF Preview"
              />
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete this sample?"
        message="This sample will be removed from the queue. This action cannot be undone."
        onConfirm={confirmDeleteSample}
        onCancel={() => { setDeleteConfirmOpen(false); setSampleToDelete(null); }}
      />
      <ConfirmDialog
        open={clearQueueConfirmOpen}
        title="Clear all samples?"
        message="All samples will be removed from the queue. This action cannot be undone."
        onConfirm={confirmClearQueue}
        onCancel={() => setClearQueueConfirmOpen(false)}
      />
    </div>
  );
}


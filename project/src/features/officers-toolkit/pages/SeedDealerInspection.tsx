import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, Eye, FileDown, FolderOpen, RotateCcw, Save, Scale, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { setChainedInspectionHandoff, type ChainedTargetAction } from '../services/crossFormChainingService';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ActionButton as SharedActionButton } from '../../../shared/components/ui/DesignSystem';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { addEmblemImageWatermark } from '../lib/pdfWatermark';
import { setupPdfUnicodeFonts } from '../../../shared/lib/pdfUnicodeFonts';
import { applyDeterministicPdfMetadata } from '../../../shared/lib/pdfDeterministic';
import { ActionButton, ExportMenu, CheckRow, Field, InspectionSummaryBar, InspectionTheme, Modal, RowTable, Section, StatusButtons, StatusInput, useInputClass } from '../inspection/ui';
import { SuggestionInput } from '../inspection/SuggestionInput';
import { getSeedVarietiesForCrop, OLMS_SEED_COMPANIES } from '../inspection/statutorySuggestions';
import { emptyStatus, formatDate, listOrNil, statusText } from '../inspection/types';
import type { DraftRecord as DraftRecordBase, PdfSubTable, Status, StatusField } from '../inspection/types';
import { exportDraftsFile, loadPersistedDrafts, loadPersistedForm, persistDraftRecords, savePersistedForm } from '../inspection/persistence';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { confirmDiscardIfDirty, useDirtyGuard } from '../inspection/useDirtyGuard';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../hooks/useOfficerJurisdictionAutofill';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import type { Dealer } from '../../../shared/types/database';


type GroundBalanceRow = { crop: string; variety: string; lotNo: string; registerQuantity: string; groundStock: string; difference: string; unit: string };
type DetentionRow = { crop: string; variety: string; lotNo: string; quantity: string; unit: string; remarks: string };
type SeizureRow = { crop: string; variety: string; lotNo: string; quantity: string; unit: string; value: string; reason: string };
type SampleRow = { crop: string; variety: string; lotNo: string; sampleCode: string; quantity: string; sourceOfSupply: string };
type MajorDefect = { checked: boolean; details: string; crop: string; cropOther: string; variety: string; lotNo: string; quantity: string };
type RectifiableDefect = { checked: boolean; remarks: string };

interface InspectionForm {
  inspectionDate: string;
  dealerName: string;
  storagePlace: string;
  salePlace: string;
  licenceNo: string;
  licenceValidity: string;
  premisesSameAsLicence: StatusField;
  premisesSuitable: StatusField;
  stockPriceBoard: StatusField;
  stockRegisterMaintained: StatusField;
  groundBalance: StatusField;
  groundBalanceRows: GroundBalanceRow[];
  containersLabelled: StatusField;
  arrivalInformed: StatusField;
  formDSubmitted: StatusField;
  formDSinceWhen: string;
  licenceOnInvoices: StatusField;
  billsIssued: StatusField;
  purchaseAuthorized: StatusField;
  rectifiableDefects: RectifiableDefect[];
  detentionMade: Status;
  detentions: DetentionRow[];
  majorDefects: MajorDefect[];
  stockSeized: Status;
  seizures: SeizureRow[];
  samples: SampleRow[];
  remarks: string;
  inspectorName: string;
  inspectorDesignation: string;
  inspectorOffice: string;
}

type DraftRecord = DraftRecordBase<InspectionForm>;

const FORM_KEY = 'tiryani-seed-inspection-form';
const DRAFTS_KEY = 'tiryani-seed-inspection-drafts';

const RECTIFIABLE_DEFECT_LABELS = [
  'Conduct of business after expiry of license within the grace period',
  'Issuance of credit/cash bill in incomplete shape',
  'Maintaining bill book and register without seed inspectors attestation',
  'Non-display of license at a conspicuous place',
  'Non-display of stock and price list',
  'Non-maintenance of book of accounts in the prescribed format',
  'Selling of seed in damaged torn out container/ packet',
];

const MAJOR_DEFECT_LABELS = [
  'Improper/incorrect labelling',
  'Labeling of imaginary names of product without there being such authorized name and such variety of seed containing unauthorized seed',
  'Labelling with imaginary names of the product without there being such an authorised name',
  'Misrepresentation and misleading statements with exaggerated claims of yields',
  'Selling of expired seed',
  'Selling of seed not included in the license',
  'Selling of spurious (genetically impure) / substandard seed',
];

const UNIT_OPTIONS = ['kg', 'quintals', 'packets', 'bags'];
export const CROP_OPTIONS = ['Bajra', 'Bengalgram', 'Blackgram', 'Castor', 'Cotton', 'Cowpea', 'Greengram', 'Groundnut', 'Maize', 'Paddy', 'Redgram', 'Safflower', 'Sesamum', 'Sorghum', 'Soybean', 'Sunflower'];
const DESIGNATION_OPTIONS = [
  'Mandal Agriculture Officer & Seed Inspector',
  'Asst. Director of Agriculture & Seed Inspector',
  'District Agriculture Officer & Seed Inspector',
];

const emptyGroundRow = (): GroundBalanceRow => ({ crop: '', variety: '', lotNo: '', registerQuantity: '', groundStock: '', difference: '', unit: 'kg' });
const emptyDetention = (): DetentionRow => ({ crop: '', variety: '', lotNo: '', quantity: '', unit: 'kg', remarks: '' });
const emptySeizure = (): SeizureRow => ({ crop: '', variety: '', lotNo: '', quantity: '', unit: 'kg', value: '', reason: '' });
const emptySample = (): SampleRow => ({ crop: '', variety: '', lotNo: '', sampleCode: '', quantity: '', sourceOfSupply: '' });

const initialForm = (): InspectionForm => ({
  inspectionDate: localTodayDate(),
  dealerName: '',
  storagePlace: '',
  salePlace: '',
  licenceNo: '',
  licenceValidity: '',
  premisesSameAsLicence: emptyStatus(),
  premisesSuitable: emptyStatus(),
  stockPriceBoard: emptyStatus(),
  stockRegisterMaintained: emptyStatus(),
  groundBalance: emptyStatus(),
  groundBalanceRows: [],
  containersLabelled: emptyStatus(),
  arrivalInformed: emptyStatus(),
  formDSubmitted: emptyStatus(),
  formDSinceWhen: '',
  licenceOnInvoices: emptyStatus(),
  billsIssued: emptyStatus(),
  purchaseAuthorized: emptyStatus(),
  rectifiableDefects: RECTIFIABLE_DEFECT_LABELS.map(() => ({ checked: false, remarks: '' })),
  detentionMade: '',
  detentions: [],
  majorDefects: MAJOR_DEFECT_LABELS.map(() => ({ checked: false, details: '', crop: '', cropOther: '', variety: '', lotNo: '', quantity: '' })),
  stockSeized: '',
  seizures: [],
  samples: [],
  remarks: '',
  inspectorName: '',
  inspectorDesignation: '',
  inspectorOffice: '',
});

/** Normalizes persisted data — fixed-length checklist arrays stay aligned with their label lists. */
function migrateForm(parsed: Partial<InspectionForm>): Partial<InspectionForm> {
  const base = initialForm();
  return {
    ...parsed,
    rectifiableDefects: RECTIFIABLE_DEFECT_LABELS.map((_, i) => parsed.rectifiableDefects?.[i] ?? base.rectifiableDefects[i]),
    majorDefects: MAJOR_DEFECT_LABELS.map((_, i) => parsed.majorDefects?.[i] ?? base.majorDefects[i]),
    samples: (parsed.samples ?? []).map((r) => ({ ...emptySample(), ...r })),
  };
}

export function SeedDealerInspection({
  embedded = false,
  onChainEnforcement,
}: {
  embedded?: boolean;
  onChainEnforcement?: (targetAction: ChainedTargetAction) => void;
} = {}) {
  const navigate = useNavigate();
  const { toasts, removeToast, showSaved, showLoaded, showDeleted, showReset, showSuccess, showInfo, showWarning } = useToast();
  const [confirmAction, setConfirmAction] = useState<{ title: string; message?: string; action: () => void } | null>(null);
  const [form, setForm] = useState<InspectionForm>(() => loadPersistedForm(FORM_KEY, initialForm, migrateForm));

  useOfficerJurisdictionAutofill((defaults) => {
    setForm((prev) =>
      patchEmptyOfficerFields(prev as unknown as Record<string, unknown>, defaults, {
        officerName: 'inspectorName',
      }) as unknown as InspectionForm
    );
  });
  const [drafts, setDrafts] = useState<DraftRecord[]>(() => loadPersistedDrafts(DRAFTS_KEY, migrateForm));
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [sameSaleAsStorage, setSameSaleAsStorage] = useState(false);
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({ 1: false, 2: false, 3: false, 4: false, 5: false, 6: false });
  const [showPreview, setShowPreview] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);
  const [draftsSearch, setDraftsSearch] = useState('');
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const previewRef = useRef<HTMLDivElement>(null);
  const inputClass = useInputClass();

  useDirtyGuard(dirty);

  useEffect(() => {
    savePersistedForm(FORM_KEY, form);
  }, [form]);

  const set = <K extends keyof InspectionForm>(key: K, value: InspectionForm[K]) => { setDirty(true); if (error) setError(''); setFieldErrors((current) => { if (!current[key as string]) return current; const next = { ...current }; delete next[key as string]; return next; }); setForm((current) => ({ ...current, [key]: value })); };
  const { dealers: directoryDealers } = useDealers('seed');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    const address = dealerAddressLine(dealer);
    set('dealerName', dealer.dealer_name);
    set('licenceNo', dealer.license_number);
    set('licenceValidity', dealer.expiry_date || '');
    set('salePlace', address);
  };
  const setStatus = (key: keyof InspectionForm, patch: Partial<StatusField>) => {
    setDirty(true);
    setForm((current) => ({ ...current, [key]: { ...(current[key] as StatusField), ...patch } }));
  };
  const toggleSection = (id: number) => setOpenSections((current) => ({ ...current, [id]: !current[id] }));

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!form.inspectionDate?.trim()) errors.inspectionDate = 'Please enter the date of inspection.';
    if (!form.dealerName?.trim()) errors.dealerName = 'Please enter the name of the dealer.';
    setFieldErrors(errors);
    return errors.inspectionDate || errors.dealerName || '';
  };

  const saveDraft = () => {
    const name = `${form.dealerName.trim() || 'Untitled dealer'} - ${formatDate(form.inspectionDate) || 'No date'}`;
    const issuedAt = drafts.find((d) => d.id === activeDraftId)?.issuedAt;
    const record: DraftRecord = { id: activeDraftId ?? `${Date.now()}`, name, savedAt: new Date().toISOString(), form, issuedAt };
    const next = activeDraftId ? drafts.map((d) => (d.id === activeDraftId ? record : d)) : [record, ...drafts];
    setDrafts(next);
    persistDraftRecords(DRAFTS_KEY, next);
    setActiveDraftId(record.id);
    setDirty(false);
    showSaved('Draft saved', name);
  };

  // Record-on-issue: the inspection becomes a cloud record only when the
  // officer actually generates the document (PDF/print/Excel).
  const issueInspection = async (): Promise<string | null> => {
    const dealer = form.dealerName.trim();
    const ok = await askConfirm({
      title: `Issue Dealer Inspection for ${dealer || 'this dealer'}?`,
      message: 'The record will be saved to cloud records.',
      confirmLabel: 'Issue',
    });
    if (!ok) return null;
    const name = `${dealer || 'Untitled dealer'} - ${formatDate(form.inspectionDate) || 'No date'}`;
    const record: DraftRecord = {
      id: activeDraftId ?? `${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      form,
      issuedAt: new Date().toISOString(),
    };
    const next = activeDraftId ? drafts.map((d) => (d.id === activeDraftId ? record : d)) : [record, ...drafts];
    setDrafts(next);
    persistDraftRecords(DRAFTS_KEY, next);
    setActiveDraftId(record.id);
    setDirty(false);
    void OfficerCloudSyncService.syncInspection('seed', record as unknown as Record<string, unknown>);
    return record.id;
  };

  const loadDraft = (draft: DraftRecord) => {
    setForm({ ...initialForm(), ...migrateForm(draft.form) });
    setActiveDraftId(draft.id);
    setShowDrafts(false);
    setDirty(false);
    showLoaded('Draft loaded', draft.name);
  };

  const deleteDraft = (id: string) => {
    setConfirmAction({
      title: 'Delete this draft?',
      message: 'The saved draft will be removed permanently.',
      action: () => {
        const draft = drafts.find((d) => d.id === id);
        const next = drafts.filter((d) => d.id !== id);
        setDrafts(next);
        persistDraftRecords(DRAFTS_KEY, next);
        if (draft?.issuedAt) void OfficerCloudSyncService.deleteInspectionRecord('seed', id);
        if (activeDraftId === id) setActiveDraftId(null);
        showDeleted('Draft deleted');
      },
    });
  };

  const exportDrafts = () => {
    exportDraftsFile('seed', drafts, `seed-inspection-drafts-${localTodayDate()}.json`);
    showInfo('Drafts exported');
  };

  const resetForm = () => {
    setConfirmAction({
      title: 'Reset form?',
      message: 'All entered data will be cleared.',
      action: () => {
        setForm(initialForm());
        setActiveDraftId(null);
        setError('');
        setDirty(false);
        setResetSpinKey((key) => key + 1);
        showReset('Form reset');
      },
    });
  };

  const openPreview = () => {
    const message = validate();
    setError(message);
    if (message) {
      setOpenSections((current) => ({ ...current, 1: true }));
      return;
    }
    setShowPreview(true);
    showInfo('Preview ready');
  };

  const printPreview = async () => {
    const message = validate();
    setError(message);
    if (message) {
      setOpenSections((current) => ({ ...current, 1: true }));
      return;
    }
    if (!(await issueInspection())) return;
    try {
      const doc = await buildPdf(form);
      await addEmblemImageWatermark(doc);
      doc.autoPrint();
      const pdfBlob = doc.output('blob');
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const printWindow = window.open(pdfUrl, '_blank');
      if (printWindow) {
        printWindow.onload = () => {
          try {
            printWindow.print();
          } catch {}
          setTimeout(() => URL.revokeObjectURL(pdfUrl), 60000);
        };
      } else {
        URL.revokeObjectURL(pdfUrl);
        showWarning('Print blocked', 'Please allow popups for this site to print the document.');
      }
    } catch (error) {
      console.error('Unable to generate PDF for printing:', error);
      showWarning('Print failed', 'Please check your connection and try again.');
    }
  };

  const generateExcel = async () => {
    const message = validate();
    setError(message);
    if (message) {
      setOpenSections((current) => ({ ...current, 1: true }));
      return;
    }
    if (!(await issueInspection())) return;
    try {
      const { exportInspectionExcel } = await import('../inspection/excelExport');
      const { items, subTables } = buildRows(form);
      const excelFileName = `Seed_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.xlsx`;
      const excelBlob = await exportInspectionExcel({
        title: 'Seed Dealer Inspection Report',
        items,
        subTables,
        dealerLabel: 'Signature of the dealer',
        dealerName: form.dealerName,
        inspectorLabel: 'Signature of the seed inspector',
        inspectorLines: [
          form.inspectorDesignation.split('&')[0].trim(),
          form.inspectorOffice.trim(),
        ].filter(Boolean),
        fileName: excelFileName,
      });
      showSuccess('Excel downloaded', excelFileName, 8000, createOpenDownloadAction({ blob: excelBlob, filename: excelFileName }));
    } catch (error) {
      console.error('Excel export failed:', error);
      setError('Excel could not be generated. Please try again.');
    }
  };

  const generatePdf = async () => {
    const message = validate();
    setError(message);
    if (message) {
      setOpenSections((current) => ({ ...current, 1: true }));
      return;
    }
    const issuedId = await issueInspection();
    if (!issuedId) return;
    try {
      const doc = await buildPdf(form);
      await addEmblemImageWatermark(doc);
      const filename = `Seed_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.pdf`;
      const pdfBlob = doc.output('blob');
      doc.save(filename);

      await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfBlob, {
        filename,
        documentCategory: 'inspection',
        documentNumber: form.licenceNo || undefined,
        documentDate: form.inspectionDate || localTodayDate(),
        sourceModule: 'seed_dealer_inspection',
        fileFormat: 'pdf',
        metadata: {
          id: issuedId,
          dealerName: form.dealerName,
          licenceNo: form.licenceNo,
          inspectionDate: form.inspectionDate,
          storagePlace: form.storagePlace,
          salePlace: form.salePlace,
        },
      });

      showSuccess('PDF downloaded', filename, 8000, createOpenDownloadAction({ blob: pdfBlob, filename, mimeType: 'application/pdf' }));
    } catch (error) {
      console.error('PDF generation failed:', error);
      setError('PDF could not be generated. Please check your connection and try again.');
    }
  };

  const checkedMajorDefects = useMemo(() => form.majorDefects.filter((d) => d.checked).length, [form.majorDefects]);

  const summary = useMemo(() => {
    const statusFields: StatusField[] = [
      form.premisesSameAsLicence, form.premisesSuitable, form.stockPriceBoard, form.stockRegisterMaintained,
      form.groundBalance, form.containersLabelled, form.arrivalInformed, form.formDSubmitted,
      form.licenceOnInvoices, form.billsIssued, form.purchaseAuthorized,
    ];
    const toggles: Status[] = [form.detentionMade, form.stockSeized];
    const textDone = [form.inspectionDate, form.dealerName, form.storagePlace || form.salePlace, form.licenceNo].filter((v) => v.trim()).length;
    const statusDone = statusFields.filter((f) => f.status !== '').length;
    const toggleDone = toggles.filter((s) => s !== '').length;
    const rectifiableDone = form.rectifiableDefects.some((d) => d.checked) ? 1 : 0;
    const majorDone = checkedMajorDefects ? 1 : 0;
    const samplesDone = form.samples.length ? 1 : 0;
    const remarksDone = form.remarks.trim() ? 1 : 0;
    const all = [...statusFields.map((f) => f.status), ...toggles];
    return {
      total: 21,
      completed: textDone + statusDone + toggleDone + rectifiableDone + majorDone + samplesDone + remarksDone,
      yes: all.filter((s) => s === 'yes').length,
      no: all.filter((s) => s === 'no').length,
      na: all.filter((s) => s === 'na').length,
      variations: form.groundBalanceRows.length,
      detained: form.detentions.length,
      offences: checkedMajorDefects,
      seized: form.seizures.length,
      samples: form.samples.length,
    };
  }, [form, checkedMajorDefects]);

  const sectionProgress = useMemo(() => ({
    1: { done: [form.inspectionDate, form.dealerName, form.storagePlace || form.salePlace, form.licenceNo].filter((v) => v.trim()).length + [form.premisesSameAsLicence, form.premisesSuitable].filter((f) => f.status !== '').length, total: 6 },
    2: { done: [form.stockPriceBoard, form.stockRegisterMaintained, form.groundBalance, form.containersLabelled].filter((f) => f.status !== '').length, total: 4 },
    3: { done: [form.arrivalInformed, form.formDSubmitted, form.licenceOnInvoices, form.billsIssued, form.purchaseAuthorized].filter((f) => f.status !== '').length, total: 5 },
    4: { done: (form.rectifiableDefects.some((d) => d.checked) ? 1 : 0) + (checkedMajorDefects ? 1 : 0), total: 2 },
    5: { done: [form.detentionMade, form.stockSeized].filter((s) => s !== '').length, total: 2 },
    6: { done: (form.samples.length ? 1 : 0) + (form.remarks.trim() ? 1 : 0), total: 2 },
  }), [form, checkedMajorDefects]);

  const filteredDrafts = useMemo(() => {
    const term = draftsSearch.trim().toLowerCase();
    if (!term) return drafts;
    return drafts.filter((draft) =>
      [draft.name, draft.form.dealerName, draft.form.licenceNo, formatDate(draft.form.inspectionDate)]
        .some((v) => String(v ?? '').toLowerCase().includes(term)),
    );
  }, [drafts, draftsSearch]);

  const handleClose = () => {
    if (!confirmDiscardIfDirty(dirty)) return;
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate('/officer-toolkit/inspection-compliance');
  };

  const handleChainEnforcement = (targetAction: ChainedTargetAction) => {
    const obsParts = [
      form.inspectionDate ? `Seed Dealer Inspection on ${form.inspectionDate}` : '',
      summary.no > 0 ? `${summary.no} non-compliance item(s) observed` : '',
      form.remarks?.trim() || '',
    ].filter(Boolean);

    setChainedInspectionHandoff({
      targetAction,
      commodity: 'seed',
      prefill: {
        sourceKind: 'inspection',
        sourceId: `seed-insp-${Date.now()}`,
        sourceLabel: `Seed Inspection (${form.inspectionDate || localTodayDate()})`,
        commodity: 'seed',
        firmName: form.dealerName,
        dealerName: form.dealerName,
        dealerAddress: form.salePlace || form.storagePlace || '',
        licenceNumber: form.licenceNo || '',
        inspectionDate: form.inspectionDate || localTodayDate(),
        observations: obsParts.join(' | '),
        products: [],
      },
    });
    if (onChainEnforcement) {
      onChainEnforcement(targetAction);
    } else {
      navigate('/officer-toolkit/inspection-compliance');
    }
  };

  return (
    <InspectionTheme tone="emerald">
    <div className={`${embedded ? 'min-h-0' : 'min-h-screen'} bg-gradient-to-br from-emerald-50 via-emerald-50 to-cyan-50 dark:from-slate-950 dark:via-emerald-950 dark:to-emerald-950 pb-10`}>
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      {confirmDialog}
      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction?.title ?? ''}
        message={confirmAction?.message}
        onConfirm={() => { const action = confirmAction?.action; setConfirmAction(null); action?.(); }}
        onCancel={() => setConfirmAction(null)}
      />
      {!embedded && (
      <header className="relative flex shrink-0 items-start justify-between gap-3 border-b border-green-100/60 bg-gradient-to-r from-green-50 via-white to-emerald-50 px-4 py-4 sm:px-6 dark:border-emerald-900/50 dark:from-emerald-950/70 dark:via-slate-900 dark:to-emerald-950/60">
        <div className="relative flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-green-600 to-emerald-600 text-white shadow-lg shadow-green-500/25">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-widest text-green-600/80 dark:text-emerald-400">Seed inspection</p>
            <h2 className="max-w-full whitespace-normal text-base font-black leading-tight text-slate-900 dark:text-white sm:text-lg">Seed dealer inspection form</h2>
          </div>
        </div>
        <button
          type="button"
          onClick={handleClose}
          className="relative inline-flex shrink-0 items-center justify-center rounded-lg border border-red-600 bg-red-600 px-3 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 hover:border-red-700"
        >
          Close
        </button>
      </header>
      )}
      <div className="relative mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
        {error && <div className="mb-4 rounded-lg border border-red-300 dark:border-red-700 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-sm font-bold text-red-700 dark:text-red-300">{error}</div>}

        <div className="mb-3 flex flex-wrap gap-2">
          <ActionButton size="sm" onClick={saveDraft} icon={Save} tone="emerald">Save Draft</ActionButton>
          <ActionButton onClick={() => setShowDrafts(true)} icon={FolderOpen} tone="white">Drafts{drafts.length ? ` (${drafts.length})` : ''}</ActionButton>
          <SharedActionButton tone="secondary" size="sm" onClick={resetForm} className="text-red-600 dark:text-red-300">
            <RotateCcw key={resetSpinKey} className="h-3.5 w-3.5 reset-ccw-spin" aria-hidden="true" />
            Reset
          </SharedActionButton>
        </div>

        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          <Field label="Inspector name" value={form.inspectorName} onChange={(v) => set('inspectorName', v)} placeholder="Inspector full name" />
          <Field label="Designation" value={form.inspectorDesignation} onChange={(v) => set('inspectorDesignation', v)} options={DESIGNATION_OPTIONS} />
          <Field label="Office" value={form.inspectorOffice} onChange={(v) => set('inspectorOffice', v)} placeholder="Office address" />
        </div>

        <div className="space-y-4">
          <Section id={1} title="Dealer and Premises" subtitle="Items 1 to 6" open={openSections[1]} onToggle={toggleSection} progress={sectionProgress[1]}>
            <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="1. Date of inspection" type="date" value={form.inspectionDate} onChange={(v) => set('inspectionDate', v)} required error={fieldErrors.inspectionDate} />
              <Field label="2. Name of the dealer" value={form.dealerName} onChange={(v) => set('dealerName', v)} placeholder="Firm / dealer name" required error={fieldErrors.dealerName} />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">3. Location and place of business</p>
              <div className="grid gap-3">
                <Field label="3(a). Sale point address" value={form.salePlace} onChange={(v) => { set('salePlace', v); if (sameSaleAsStorage) set('storagePlace', v); }} placeholder="D.no, Village, Mandal" />
                <label className="-my-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={sameSaleAsStorage}
                    onChange={(e) => {
                      setSameSaleAsStorage(e.target.checked);
                      if (e.target.checked) set('storagePlace', form.salePlace);
                    }}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
                  />
                  Same as sale point address
                </label>
                <Field label="3(b). Storage point address" value={form.storagePlace} onChange={(v) => { set('storagePlace', v); if (sameSaleAsStorage) setSameSaleAsStorage(false); }} placeholder="D.no, Village, Mandal" />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="4(a). Seed license no." value={form.licenceNo} onChange={(v) => set('licenceNo', v)} placeholder="License number" />
              <Field label="4(b). License validity" type="date" value={form.licenceValidity} onChange={(v) => set('licenceValidity', v)} />
            </div>
            <StatusInput label="5. Whether stock and sale premises are the same as mentioned in the license" field={form.premisesSameAsLicence} onChange={(p) => setStatus('premisesSameAsLicence', p)} remarksWhen="no" />
            <StatusInput label="6. Whether the premises are suitable for stocking and sale as per provisions of the Act and Rules" field={form.premisesSuitable} onChange={(p) => setStatus('premisesSuitable', p)} remarksWhen="no" />
          </Section>

          <Section id={2} title="Stock and Register Verification" subtitle="Items 7 to 10" open={openSections[2]} onToggle={toggleSection} progress={sectionProgress[2]}>
            <StatusInput label="7. Whether stock and price board exhibited as per the SCO, 1983" field={form.stockPriceBoard} onChange={(p) => setStatus('stockPriceBoard', p)} remarksWhen="no" />
            <StatusInput label="8. Whether stock register & sale invoices are maintained properly" field={form.stockRegisterMaintained} onChange={(p) => setStatus('stockRegisterMaintained', p)} remarksWhen="no" />
            <StatusInput label="9. Whether ground balance is tallying with the stock register (if not give lot-wise details separately)" field={form.groundBalance} onChange={(p) => setStatus('groundBalance', p)} remarksWhen="no" />
            {form.groundBalance.status === 'no' && (
              <RowTable<GroundBalanceRow>
                title="Lot-wise details"
                rows={form.groundBalanceRows}
                onChange={(rows) => set('groundBalanceRows', rows)}
                empty={emptyGroundRow}
                addLabel="Add lot"
                columns={[
                  { key: 'crop', label: 'Crop', type: 'select', options: CROP_OPTIONS, allowOther: true },
                  { key: 'variety', label: 'Variety', suggestions: (r) => getSeedVarietiesForCrop(r.crop), placeholder: 'Type variety...' },
                  { key: 'lotNo', label: 'Lot no.' },
                  { key: 'registerQuantity', label: 'Stock register quantity' },
                  { key: 'groundStock', label: 'Ground stock' },
                  { key: 'difference', label: 'Difference', compute: (r) => {
                    const reg = parseFloat(r.registerQuantity);
                    const ground = parseFloat(r.groundStock);
                    if (Number.isNaN(reg) || Number.isNaN(ground)) return '';
                    return String(reg - ground);
                  }, dependsOn: ['registerQuantity', 'groundStock'] },
                  { key: 'unit', label: 'Unit', type: 'select', options: UNIT_OPTIONS },
                ]}
              />
            )}
            <StatusInput label="10. Whether containers/packets/bags are labelled as per the provisions of the Seeds Act" field={form.containersLabelled} onChange={(p) => setStatus('containersLabelled', p)} remarksWhen="no" />
          </Section>

          <Section id={3} title="Compliance Verification" subtitle="Items 11 to 15" open={openSections[3]} onToggle={toggleSection} progress={sectionProgress[3]}>
            <StatusInput label="11. Whether the dealer is informing arrivals of seeds before commencement of sale" field={form.arrivalInformed} onChange={(p) => setStatus('arrivalInformed', p)} remarksWhen="no" />
            <StatusInput label="12. Whether the dealer is submitting Form D regularly" field={form.formDSubmitted} onChange={(p) => setStatus('formDSubmitted', p)} remarksWhen="no" />
            {form.formDSubmitted.status === 'no' && (
              <Field label="If no, since when has the dealer failed to submit Form D" type="date" value={form.formDSinceWhen} onChange={(v) => set('formDSinceWhen', v)} />
            )}
            <StatusInput label="13. Whether the License No. is mentioned on the sales invoices/cash memos" field={form.licenceOnInvoices} onChange={(p) => setStatus('licenceOnInvoices', p)} remarksWhen="no" />
            <StatusInput label="14. Whether the dealer is issuing proper bills to the farmer containing details of variety, lot no, price, validity, etc." field={form.billsIssued} onChange={(p) => setStatus('billsIssued', p)} remarksWhen="no" />
            <StatusInput label="15. Whether the dealer is purchasing stocks from approved and authorized sources or not (verify purchase invoices)" field={form.purchaseAuthorized} onChange={(p) => setStatus('purchaseAuthorized', p)} remarksWhen="no" />
          </Section>

          <Section id={4} title="Defects and Violations" subtitle="Items 16 and 18" open={openSections[4]} onToggle={toggleSection} progress={sectionProgress[4]}>
            <p className="text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">16. Defects noticed which are rectifiable</p>
            <div className="grid gap-2">
              {RECTIFIABLE_DEFECT_LABELS.map((label, index) => {
                const item = form.rectifiableDefects[index];
                return (
                  <CheckRow
                    key={label}
                    label={label}
                    checked={item.checked}
                    onToggle={(checked) => set('rectifiableDefects', form.rectifiableDefects.map((d, i) => (i === index ? { ...d, checked } : d)))}
                  >
                    <Field label="Remarks" value={item.remarks} onChange={(v) => set('rectifiableDefects', form.rectifiableDefects.map((d, i) => (i === index ? { ...d, remarks: v } : d)))} />
                  </CheckRow>
                );
              })}
            </div>
            <p className="mt-3 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">
              18. Major defects noticed (details to be given){checkedMajorDefects ? ` - ${checkedMajorDefects} selected` : ''}
            </p>
            <div className="grid gap-2">
              {MAJOR_DEFECT_LABELS.map((label, index) => {
                const item = form.majorDefects[index];
                const update = (patch: Partial<MajorDefect>) => set('majorDefects', form.majorDefects.map((d, i) => (i === index ? { ...d, ...patch } : d)));
                return (
                  <CheckRow key={label} label={label} checked={item.checked} onToggle={(checked) => update({ checked })}>
                    <Field label="Details / description" textarea value={item.details} onChange={(v) => update({ details: v })} />
                    <div className="grid gap-2 sm:grid-cols-4">
                      <div>
                        <Field label="Crop" value={item.crop} onChange={(v) => update({ crop: v, cropOther: v === 'Other' ? item.cropOther : '' })} options={[...CROP_OPTIONS, 'Other']} />
                        {item.crop === 'Other' && (
                          <input value={item.cropOther} onChange={(e) => update({ cropOther: e.target.value })} placeholder="Enter crop" className={`${inputClass} mt-1`} autoFocus />
                        )}
                      </div>
                      <label className="block">
                        <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">Variety</span>
                        <SuggestionInput
                          value={item.variety}
                          onChange={(v) => update({ variety: v })}
                          suggestions={getSeedVarietiesForCrop(item.crop === 'Other' ? item.cropOther : item.crop)}
                          placeholder="Type variety..."
                          className={inputClass}
                        />
                      </label>
                      <Field label="Lot number" value={item.lotNo} onChange={(v) => update({ lotNo: v })} />
                      <Field label="Quantity" value={item.quantity} onChange={(v) => update({ quantity: v })} />
                    </div>
                  </CheckRow>
                );
              })}
            </div>
          </Section>

          <Section id={5} title="Detention and Seizure" subtitle="Items 17 and 19" open={openSections[5]} onToggle={toggleSection} progress={sectionProgress[5]}>
            <div>
              <p className="mb-1 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">17. Whether any stocks are detained</p>
              <StatusButtons value={form.detentionMade} onChange={(v) => set('detentionMade', v)} />
            </div>
            {form.detentionMade === 'yes' && (
              <RowTable<DetentionRow>
                title="Detention details (variety, lot no., quantity detained)"
                rows={form.detentions}
                onChange={(rows) => set('detentions', rows)}
                empty={emptyDetention}
                addLabel="Add detention"
                columns={[
                  { key: 'crop', label: 'Crop', type: 'select', options: CROP_OPTIONS, allowOther: true },
                  { key: 'variety', label: 'Variety', suggestions: (r) => getSeedVarietiesForCrop(r.crop), placeholder: 'Type variety...' },
                  { key: 'lotNo', label: 'Lot no.' },
                  { key: 'quantity', label: 'Quantity detained' },
                  { key: 'unit', label: 'Unit', type: 'select', options: UNIT_OPTIONS },
                  { key: 'remarks', label: 'Remarks' },
                ]}
              />
            )}
            <div>
              <p className="mb-1 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">19. Whether any stocks seized?</p>
              <StatusButtons value={form.stockSeized} onChange={(v) => set('stockSeized', v)} />
            </div>
            {form.stockSeized === 'yes' && (
              <RowTable<SeizureRow>
                title="Stock seized details"
                rows={form.seizures}
                onChange={(rows) => set('seizures', rows)}
                empty={emptySeizure}
                addLabel="Add seized stock"
                columns={[
                  { key: 'crop', label: 'Crop', type: 'select', options: CROP_OPTIONS, allowOther: true },
                  { key: 'variety', label: 'Variety', suggestions: (r) => getSeedVarietiesForCrop(r.crop), placeholder: 'Type variety...' },
                  { key: 'lotNo', label: 'Lot number' },
                  { key: 'quantity', label: 'Quantity' },
                  { key: 'unit', label: 'Unit', type: 'select', options: UNIT_OPTIONS },
                  { key: 'value', label: 'Value' },
                  { key: 'reason', label: 'Reason for seizure' },
                ]}
              />
            )}
          </Section>

          <Section id={6} title="Seed Samples and Remarks" subtitle="Items 20 and 21" open={openSections[6]} onToggle={toggleSection} progress={sectionProgress[6]}>
            <RowTable<SampleRow>
              title="20. Details of seed samples drawn (crop / variety / lot no.)"
              rows={form.samples}
              onChange={(rows) => set('samples', rows)}
              empty={emptySample}
              addLabel="Add sample"
              columns={[
                { key: 'crop', label: 'Crop', type: 'select', options: CROP_OPTIONS, allowOther: true },
                { key: 'variety', label: 'Variety / hybrid', suggestions: (r) => getSeedVarietiesForCrop(r.crop), placeholder: 'Type variety...' },
                { key: 'lotNo', label: 'Lot no.' },
                { key: 'sampleCode', label: 'Sample code' },
                { key: 'quantity', label: 'Quantity' },
                { key: 'sourceOfSupply', label: 'Source of supply', suggestions: OLMS_SEED_COMPANIES, placeholder: 'Type seed company...' },
              ]}
            />
            <Field label="21. Remarks" textarea value={form.remarks} onChange={(v) => set('remarks', v)} placeholder="Enter overall observations or remarks..." />
          </Section>
        </div>

        <InspectionSummaryBar
          completed={summary.completed}
          total={summary.total}
          stats={[
            { label: 'Yes', value: summary.yes, tone: 'yes' },
            { label: 'No', value: summary.no, tone: 'no' },
            { label: 'N/A', value: summary.na },
            { label: 'Variations', value: summary.variations },
            { label: 'Detained', value: summary.detained },
            { label: 'Offences', value: summary.offences },
            { label: 'Seized', value: summary.seized },
            { label: 'Samples', value: summary.samples },
          ]}
          actions={
            <>
              <ActionButton size="sm" onClick={openPreview} icon={Eye} tone="white">Preview</ActionButton>
              <ExportMenu tone="emerald" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
            </>
          }
        />

        <div className="mt-4 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                Enforcement Actions
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                Carry forward this dealer&apos;s details, licence no., inspection date, and observations.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton size="sm" onClick={() => handleChainEnforcement('stop_sale')} icon={ShieldAlert} tone="white">Issue Stop Sale</ActionButton>
              <ActionButton size="sm" onClick={() => handleChainEnforcement('show_cause')} icon={Scale} tone="white">Issue Show Cause</ActionButton>
            </div>
          </div>
        </div>
      </div>

      {showDrafts && (
        <Modal title="Saved inspections" wide onClose={() => setShowDrafts(false)}>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton onClick={exportDrafts} icon={FileDown} tone="emerald" disabled={!drafts.length} size="sm">Export</ActionButton>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={draftsSearch}
                onChange={(event) => setDraftsSearch(event.target.value)}
                placeholder="Search saved inspections"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
              />
              {draftsSearch && <SearchClearButton onClick={() => setDraftsSearch('')} />}
            </div>
          </div>
          {drafts.length === 0 ? (
            <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">No inspections saved yet.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Inspection</th>
                    <th className="px-3 py-2">Dealer</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDrafts.map((draft) => (
                    <tr key={draft.id}>
                      <td className="px-3 py-2 font-black">{draft.name}</td>
                      <td className="px-3 py-2">{draft.form.dealerName || '-'}</td>
                      <td className="px-3 py-2">{formatDate(draft.form.inspectionDate) || new Date(draft.savedAt).toLocaleDateString()}</td>
                      <td className="px-3 py-2">
                        {draft.issuedAt ? (
                          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Issued</span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">Draft</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <ActionButton onClick={() => loadDraft(draft)} tone="emerald" size="sm">Edit</ActionButton>
                          <ActionButton onClick={() => deleteDraft(draft.id)} icon={Trash2} tone="danger" size="sm" aria-label="Delete saved inspection" className="px-2" />
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredDrafts.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-8 text-center font-semibold text-slate-500 dark:text-slate-400">No matching inspections.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {showPreview && (
        <Modal title="Inspection preview" onClose={() => setShowPreview(false)} wide footer={
          <div className="flex items-center gap-2">
            <ExportMenu tone="emerald" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
          </div>
        }>
          <div ref={previewRef}>
            <Preview form={form} />
          </div>
        </Modal>
      )}

    </div>
    </InspectionTheme>
  );
}

function buildRows(form: InspectionForm): { items: string[][]; subTables: PdfSubTable[] } {
  const rectifiable = form.rectifiableDefects
    .map((d, i) => (d.checked ? `- ${RECTIFIABLE_DEFECT_LABELS[i]}${d.remarks.trim() ? ` (${d.remarks.trim()})` : ''}` : ''))
    .filter(Boolean);
  const major = form.majorDefects
    .map((d, i) => {
      if (!d.checked) return '';
      const cropName = d.crop === 'Other' ? d.cropOther : d.crop;
      const parts = [d.details, cropName && `Crop: ${cropName}`, d.variety && `Variety: ${d.variety}`, d.lotNo && `Lot no.: ${d.lotNo}`, d.quantity && `Qty: ${d.quantity}`].filter((p) => p && p.trim());
      return `- ${MAJOR_DEFECT_LABELS[i]}${parts.length ? `\n   ${parts.join('; ')}` : ''}`;
    })
    .filter(Boolean);

  const items: string[][] = [
    ['1', 'Date of inspection', formatDate(form.inspectionDate)],
    ['2', 'Name of the dealer', form.dealerName || '-'],
    ['3', 'Location and place of business', ''],
    ['3(a)', 'Sale point address', form.salePlace || '-'],
    ['3(b)', 'Storage point address', form.storagePlace || '-'],
    ['4', 'Seed license no. and its validity', [form.licenceNo, form.licenceValidity && `Valid up to: ${formatDate(form.licenceValidity)}`].filter(Boolean).join(' - ') || '-'],
    ['5', 'Whether stock and sale premises are the same as mentioned in the license', statusText(form.premisesSameAsLicence)],
    ['6', 'Whether the premises are suitable for stocking and sale as per provisions of the Act and Rules', statusText(form.premisesSuitable)],
    ['7', 'Whether stock and price board exhibited as per the SCO, 1983', statusText(form.stockPriceBoard)],
    ['8', 'Whether stock register & sale invoices are maintained properly', statusText(form.stockRegisterMaintained)],
    ['9', 'Whether ground balance is tallying with the stock register (if not, lot-wise details given separately)', `${statusText(form.groundBalance)}${form.groundBalance.status === 'no' && form.groundBalanceRows.length ? `\n${listOrNil(form.groundBalanceRows, 'lot(s)')}` : ''}`],
    ['10', 'Whether containers/packets/bags are labelled as per the provisions of the Seeds Act', statusText(form.containersLabelled)],
    ['11', 'Whether the dealer is informing arrivals of seeds before commencement of sale', statusText(form.arrivalInformed)],
    ['12', 'Whether the dealer is submitting Form D regularly; if not, since how long has he failed', `${statusText(form.formDSubmitted)}${form.formDSubmitted.status === 'no' && form.formDSinceWhen ? `\nSince: ${formatDate(form.formDSinceWhen)}` : ''}`],
    ['13', 'Whether the License No. is mentioned on the sales invoices/cash memos', statusText(form.licenceOnInvoices)],
    ['14', 'Whether the dealer is issuing proper bills to the farmer containing details of variety, lot no., price, validity, etc.', statusText(form.billsIssued)],
    ['15', 'Whether the dealer is purchasing stocks from approved and authorized sources or not (verify purchase invoices)', statusText(form.purchaseAuthorized)],
    ['16', 'Defects noticed which are rectifiable', rectifiable.length ? rectifiable.join('\n') : 'Nil'],
    ['17', 'Whether any stocks are detained (variety, lot no., quantity detained)', form.detentionMade === 'yes' ? listOrNil(form.detentions, 'detention(s)') : form.detentionMade === 'no' ? 'No' : form.detentionMade === 'na' ? 'N/A' : '-'],
    ['18', 'Major defects noticed (details)', major.length ? major.join('\n') : 'Nil'],
    ['19', 'Whether any stocks seized?', form.stockSeized === 'yes' ? listOrNil(form.seizures, 'seizure(s)') : form.stockSeized === 'no' ? 'No' : form.stockSeized === 'na' ? 'N/A' : '-'],
    ['20', 'Details of seed samples drawn (crop / variety / lot no.)', listOrNil(form.samples, 'sample(s)')],
    ['21', 'Remarks', form.remarks.trim() || '-'],
  ];

  const subTables: PdfSubTable[] = [];
  if (form.groundBalance.status === 'no' && form.groundBalanceRows.length) subTables.push({ title: 'Item 9 - Lot-wise ground balance details', head: ['Crop', 'Variety', 'Lot no.', 'Stock register quantity', 'Ground stock', 'Difference', 'Unit'], body: form.groundBalanceRows.map((r) => [r.crop, r.variety, r.lotNo, r.registerQuantity, r.groundStock, r.difference, r.unit]) });
  if (form.detentionMade === 'yes' && form.detentions.length) subTables.push({ title: 'Item 17 - Detentions made', head: ['Crop', 'Variety', 'Lot no.', 'Quantity detained', 'Unit', 'Remarks'], body: form.detentions.map((r) => [r.crop, r.variety, r.lotNo, r.quantity, r.unit, r.remarks]) });
  if (form.stockSeized === 'yes' && form.seizures.length) subTables.push({ title: 'Item 19 - Stock seized', head: ['Crop', 'Variety', 'Lot number', 'Quantity', 'Unit', 'Value', 'Reason for seizure'], body: form.seizures.map((r) => [r.crop, r.variety, r.lotNo, r.quantity, r.unit, r.value, r.reason]) });
  if (form.samples.length) subTables.push({ title: 'Item 20 - Seed samples drawn', head: ['Crop', 'Variety / hybrid', 'Lot no.', 'Sample code', 'Quantity', 'Source of supply'], body: form.samples.map((r) => [r.crop, r.variety, r.lotNo, r.sampleCode, r.quantity, r.sourceOfSupply]) });
  return { items, subTables };
}

async function buildPdf(form: InspectionForm) {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF('p', 'mm', 'a4');
  applyDeterministicPdfMetadata(doc, `${form.dealerName}|${form.inspectionDate}`);
  doc.setLineHeightFactor(1.15);
  await setupPdfUnicodeFonts(doc);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const bottom = pageHeight - 14;
  const { items, subTables } = buildRows(form);

  doc.setFont('times', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 83, 45);
  const seedTitle = 'Seed Dealer Inspection Report';
  doc.text(seedTitle, pageWidth / 2, 16, { align: 'center' });
  const seedTitleWidth = doc.getTextWidth(seedTitle);
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(0.4);
  doc.line(pageWidth / 2 - seedTitleWidth / 2, 18, pageWidth / 2 + seedTitleWidth / 2, 18);
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);

  autoTable(doc, {
    startY: 22,
    margin: { top: 16, left: margin, right: margin, bottom: 14 },
    rowPageBreak: 'avoid',
    theme: 'grid',
    head: [['No.', 'Particulars', 'Observation / Remarks']],
    body: items,
    styles: { font: 'times', fontSize: 10, cellPadding: 1.5, lineWidth: 0.15, lineColor: [71, 85, 105], textColor: [15, 23, 42], valign: 'top' },
    headStyles: { fillColor: [236, 253, 245], textColor: [20, 83, 45], fontStyle: 'bold', lineWidth: 0.2, lineColor: [30, 41, 59] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: { 0: { cellWidth: 12, halign: 'center' }, 1: { cellWidth: 78 }, 2: { cellWidth: pageWidth - margin * 2 - 90 } },
  });

  let y = (doc as any).lastAutoTable.finalY;
  for (const table of subTables) {
    if (y + 20 > bottom) {
      doc.addPage();
      y = 16;
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(20, 83, 45);
    doc.text(table.title, margin, y + 6);
    doc.setTextColor(15, 23, 42);
    autoTable(doc, {
      startY: y + 8,
      margin: { top: 16, left: margin, right: margin, bottom: 14 },
      rowPageBreak: 'avoid',
      theme: 'grid',
      tableWidth: 'auto',
      head: [table.head],
      body: table.body,
      styles: { font: 'times', fontSize: 9.5, cellPadding: 1.2, lineWidth: 0.15, lineColor: [71, 85, 105], textColor: [15, 23, 42], halign: 'center' },
      headStyles: { fillColor: [236, 253, 245], textColor: [20, 83, 45], fontStyle: 'bold', lineWidth: 0.2, lineColor: [30, 41, 59] },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });
    y = (doc as any).lastAutoTable.finalY;
  }

  if (y + 30 > bottom) {
    doc.addPage();
    y = 16;
  }
  const signatureY = y + 14;
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const dealerLabel = 'Signature of the dealer';
  const dealerWidth = doc.getTextWidth(dealerLabel);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.line(margin, signatureY - 4.5, margin + dealerWidth, signatureY - 4.5);
  doc.text(dealerLabel, margin, signatureY);
  const dealerCenterX = margin + dealerWidth / 2;
  const signatureLabel = 'Signature of the seed inspector';
  const signatureWidth = doc.getTextWidth(signatureLabel);
  doc.line(pageWidth - margin - signatureWidth, signatureY - 4.5, pageWidth - margin, signatureY - 4.5);
  doc.text(signatureLabel, pageWidth - margin, signatureY, { align: 'right' });
  const signatureCenterX = pageWidth - margin - signatureWidth / 2;
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setFont('times', 'italic');
  if (form.dealerName.trim()) doc.text(`(${form.dealerName.trim()})`, dealerCenterX, signatureY + 5, { align: 'center' });
  [
    form.inspectorDesignation.split('&')[0].trim(),
    form.inspectorOffice.trim(),
  ]
    .filter(Boolean)
    .forEach((line, i) => doc.text(line, signatureCenterX, signatureY + 5 + i * 4, { align: 'center' }));

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('times', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`${i}/${totalPages}`, margin, pageHeight - 6);
    doc.setFont('courier', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(128);
    doc.text('AGRONIX', pageWidth - margin, pageHeight - 6, { align: 'right' });
    doc.setTextColor(0, 0, 0);
  }
  return doc;
}

function Preview({ form }: { form: InspectionForm }) {
  const { items, subTables } = buildRows(form);
  return (
    <div className="text-slate-900 dark:text-white" style={{ fontFamily: "'Times New Roman', Times, serif", lineHeight: 1.15 }}>
      <h3 className="mb-3 text-center text-base font-black">Seed Dealer Inspection Report</h3>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-emerald-50 dark:bg-emerald-950/40">
              <th className="w-12 border border-slate-400 px-2 py-1 text-left font-bold">No.</th>
              <th className="w-[42%] border border-slate-400 px-2 py-1 text-left font-bold">Particulars</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Observation / Remarks</th>
            </tr>
          </thead>
          <tbody>
            {items.map(([no, label, value]) => (
              <tr key={no}>
                <td className="border border-slate-400 px-2 py-1 text-center align-top font-semibold">{no}</td>
                <td className="border border-slate-400 px-2 py-1 align-top">{label}</td>
                <td className="whitespace-pre-line border border-slate-400 px-2 py-1 align-top font-semibold">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {subTables.map((table) => (
        <div key={table.title} className="mt-4">
          <p className="mb-1 text-xs font-black">{table.title}</p>
          <div className="overflow-x-auto">
            <table className="w-auto border-collapse border border-slate-400 text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800">{table.head.map((h) => <th key={h} className="border border-slate-400 px-4 py-1 text-center font-bold">{h}</th>)}</tr>
              </thead>
              <tbody>
                {table.body.map((row, i) => (
                  <tr key={i}>{row.map((cell, j) => <td key={j} className="border border-slate-400 px-4 py-1 text-center">{cell || '-'}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="mt-8 flex justify-between text-xs font-bold signature-wrapper">
        <div className="signature-block signature-left">
          <p className="signature-label">Signature of the dealer</p>
          {form.dealerName.trim() && <p className="signature-name">({form.dealerName.trim()})</p>}
        </div>
        <div className="signature-block signature-right">
          <p className="signature-label">Signature of the seed inspector</p>
          {[
            form.inspectorDesignation.split('&')[0].trim(),
            form.inspectorOffice.trim(),
          ].filter(Boolean).map((line) => (
            <p key={line} className="signature-name">{line}</p>
          ))}
        </div>
      </div>
    </div>
  );
}

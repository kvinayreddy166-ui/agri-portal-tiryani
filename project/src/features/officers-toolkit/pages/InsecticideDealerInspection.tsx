import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ClipboardCheck, Eye, FileDown, FolderOpen, RotateCcw, Save, Scale, Search, ShieldAlert, Trash2 } from 'lucide-react';
import { setChainedInspectionHandoff, type ChainedTargetAction } from '../services/crossFormChainingService';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ActionButton as SharedActionButton } from '../../../shared/components/ui/DesignSystem';
import { DateClearButton } from '../../../shared/components/ui/DateInput';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { addEmblemImageWatermark } from '../lib/pdfWatermark';
import { setupPdfUnicodeFonts } from '../../../shared/lib/pdfUnicodeFonts';
import { applyDeterministicPdfMetadata } from '../../../shared/lib/pdfDeterministic';
import { ActionButton, ExportMenu, Field, InspectionSummaryBar, InspectionTheme, Modal, RowTable, Section, StatusButtons, StatusInput, useInputClass } from '../inspection/ui';
import { PESTICIDE_MANUFACTURER_SUGGESTIONS, PESTICIDE_TECHNICAL_SUGGESTIONS } from '../inspection/statutorySuggestions';
import { emptyStatus, formatDate, listOrNil, statusText, toggleText } from '../inspection/types';
import type { DraftRecord as DraftRecordBase, PdfSubTable, Status, StatusField } from '../inspection/types';
import { exportDraftsFile, loadPersistedDrafts, loadPersistedForm, persistDraftRecords, savePersistedForm } from '../inspection/persistence';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { confirmDiscardIfDirty, useDirtyGuard } from '../inspection/useDirtyGuard';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../hooks/useOfficerJurisdictionAutofill';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import type { Dealer } from '../../../shared/types/database';

type VariationRow = { productName: string; brandName: string; batchNumber: string; bookStock: string; physicalStock: string; variation: string; remarks: string };
type DetainedRow = { productName: string; brandName: string; manufacturer: string; batchNumber: string; quantity: string; detentionReason: string };
type SeizureRow = { productName: string; brandName: string; manufacturer: string; batchNumber: string; quantity: string; value: string; reason: string };
type SampleRow = { tradeName: string; technicalName: string; sampleCode: string; batchNumber: string; quantity: string; manufacturer: string };

interface InspectionForm {
  inspectionDate: string;
  dealerName: string;
  licenceHolderName: string;
  licenceNo: string;
  sellingPointDoorNo: string;
  storagePointDoorNo: string;
  premisesSameAsLicence: StatusField;
  licenceFormIII: StatusField;
  licenceDisplayed: StatusField;
  stockPriceBoard: StatusField;
  stockReportUpdated: StatusField;
  stockBalanceTallied: StatusField;
  variationRows: VariationRow[];
  sellingUnlicensed: StatusField;
  licenceOnInvoices: StatusField;
  purchaserSignature: StatusField;
  purchaseAuthorized: StatusField;
  registerCertificate: StatusField;
  storedAsPerAct: StatusField;
  expiredSegregated: StatusField;
  stockReportsRegular: StatusField;
  formDFailedSince: string;
  detained: Status;
  detentionRows: DetainedRow[];
  rectifiableNature: string;
  majorOffenceCommitted: Status;
  seizureRows: SeizureRow[];
  samplesDrawn: Status;
  sampleRows: SampleRow[];
  remarks: string;
  inspectorName: string;
  inspectorDesignation: string;
  inspectorOffice: string;
}

type DraftRecord = DraftRecordBase<InspectionForm>;

const FORM_KEY = 'tiryani-insecticide-inspection-form';
const DRAFTS_KEY = 'tiryani-insecticide-inspection-drafts';

const DESIGNATION_OPTIONS = [
  'Mandal Agriculture Officer & Insecticide Inspector',
  'Asst. Director of Agriculture & Insecticide Inspector',
  'District Agriculture Officer & Insecticide Inspector',
];

const emptyVariation = (): VariationRow => ({ productName: '', brandName: '', batchNumber: '', bookStock: '', physicalStock: '', variation: '', remarks: '' });
const emptyDetained = (): DetainedRow => ({ productName: '', brandName: '', manufacturer: '', batchNumber: '', quantity: '', detentionReason: '' });
const emptySeizure = (): SeizureRow => ({ productName: '', brandName: '', manufacturer: '', batchNumber: '', quantity: '', value: '', reason: '' });
const emptySample = (): SampleRow => ({ tradeName: '', technicalName: '', sampleCode: '', batchNumber: '', quantity: '', manufacturer: '' });

const initialForm = (): InspectionForm => ({
  inspectionDate: localTodayDate(),
  dealerName: '',
  licenceHolderName: '',
  licenceNo: '',
  sellingPointDoorNo: '',
  storagePointDoorNo: '',
  premisesSameAsLicence: emptyStatus(),
  licenceFormIII: emptyStatus(),
  licenceDisplayed: emptyStatus(),
  stockPriceBoard: emptyStatus(),
  stockReportUpdated: emptyStatus(),
  stockBalanceTallied: emptyStatus(),
  variationRows: [],
  sellingUnlicensed: emptyStatus(),
  licenceOnInvoices: emptyStatus(),
  purchaserSignature: emptyStatus(),
  purchaseAuthorized: emptyStatus(),
  registerCertificate: emptyStatus(),
  storedAsPerAct: emptyStatus(),
  expiredSegregated: emptyStatus(),
  stockReportsRegular: emptyStatus(),
  formDFailedSince: '',
  detained: '',
  detentionRows: [],
  rectifiableNature: '',
  majorOffenceCommitted: '',
  seizureRows: [],
  samplesDrawn: '',
  sampleRows: [],
  remarks: '',
  inspectorName: '',
  inspectorDesignation: '',
  inspectorOffice: '',
});

/** Migrates older persisted shapes (e.g. pre-rename sample row keys) to the current form shape. */
function migrateForm(parsed: Partial<InspectionForm>): Partial<InspectionForm> {
  const next = { ...parsed };
  const rows = (parsed as { sampleRows?: Record<string, string> | undefined }).sampleRows;
  if (Array.isArray(rows)) {
    next.sampleRows = rows.map((r) => ({
      tradeName: r.tradeName ?? r.productName ?? '',
      technicalName: r.technicalName ?? r.brandName ?? '',
      sampleCode: r.sampleCode ?? '',
      batchNumber: r.batchNumber ?? '',
      quantity: r.quantity ?? '',
      manufacturer: r.manufacturer ?? '',
    }));
  }
  return next;
}

export function InsecticideDealerInspection({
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
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({ 1: false, 2: false, 3: false, 4: false, 5: false, 6: false });
  const [sameStorageAsSale, setSameStorageAsSale] = useState(false);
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
  const { dealers: directoryDealers } = useDealers('pesticide');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    const address = dealerAddressLine(dealer);
    set('dealerName', dealer.dealer_name);
    set('licenceHolderName', dealer.dealer_name);
    set('licenceNo', dealer.license_number);
    set('sellingPointDoorNo', address);
  };
  const setStatus = (key: keyof InspectionForm, patch: Partial<StatusField>) => {
    setDirty(true);
    setForm((current) => ({ ...current, [key]: { ...(current[key] as StatusField), ...patch } }));
  };
  const toggleSection = (id: number) => setOpenSections((current) => ({ ...current, [id]: !current[id] }));

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!form.inspectionDate?.trim()) errors.inspectionDate = 'Please enter the date of inspection.';
    if (!form.dealerName?.trim()) errors.dealerName = 'Please enter the name of the dealer / firm.';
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
    void OfficerCloudSyncService.syncInspection('pesticide', record as unknown as Record<string, unknown>);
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
        if (draft?.issuedAt) void OfficerCloudSyncService.deleteInspectionRecord('pesticide', id);
        if (activeDraftId === id) setActiveDraftId(null);
        showDeleted('Draft deleted');
      },
    });
  };

  const exportDrafts = () => {
    exportDraftsFile('insecticide', drafts, `insecticide-inspection-drafts-${localTodayDate()}.json`);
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
      const excelFileName = `Insecticide_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.xlsx`;
      const excelBlob = await exportInspectionExcel({
        title: 'Insecticide Dealer Inspection Report',
        items,
        subTables,
        dealerLabel: 'Signature of dealer',
        dealerName: form.dealerName,
        inspectorLabel: 'Signature of Insecticide Inspector',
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
      const filename = `Insecticide_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.pdf`;
      const pdfBlob = doc.output('blob');
      doc.save(filename);

      await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfBlob, {
        filename,
        documentCategory: 'inspection',
        documentNumber: form.licenceNo || undefined,
        documentDate: form.inspectionDate || localTodayDate(),
        sourceModule: 'insecticide_dealer_inspection',
        fileFormat: 'pdf',
        metadata: {
          id: issuedId,
          dealerName: form.dealerName,
          licenceNo: form.licenceNo,
          licenceHolderName: form.licenceHolderName,
          inspectionDate: form.inspectionDate,
        },
      });

      showSuccess('PDF downloaded', filename, 8000, createOpenDownloadAction({ blob: pdfBlob, filename, mimeType: 'application/pdf' }));
    } catch (error) {
      console.error('PDF generation failed:', error);
      setError('PDF could not be generated. Please check your connection and try again.');
    }
  };

  const summary = useMemo(() => {
    const statusFields: StatusField[] = [
      form.premisesSameAsLicence, form.licenceFormIII, form.licenceDisplayed, form.stockPriceBoard, form.stockReportUpdated, form.stockBalanceTallied,
      form.sellingUnlicensed, form.licenceOnInvoices, form.purchaserSignature, form.purchaseAuthorized,
      form.registerCertificate, form.storedAsPerAct, form.expiredSegregated, form.stockReportsRegular,
    ];
    const toggles: Status[] = [form.detained, form.majorOffenceCommitted, form.samplesDrawn];
    const textDone = [form.inspectionDate, form.dealerName].filter((v) => v.trim()).length
      + ([form.licenceNo, form.sellingPointDoorNo, form.storagePointDoorNo].every((v) => v.trim()) ? 1 : 0);
    const statusDone = statusFields.filter((f) => f.status !== '').length;
    const toggleDone = toggles.filter((s) => s !== '').length;
    const remarksDone = form.remarks.trim() ? 1 : 0;
    const all = [...statusFields.map((f) => f.status), ...toggles];
    return {
      total: 21,
      completed: textDone + statusDone + toggleDone + remarksDone,
      yes: all.filter((s) => s === 'yes').length,
      no: all.filter((s) => s === 'no').length,
      na: all.filter((s) => s === 'na').length,
      variations: form.variationRows.length,
      detained: form.detentionRows.length,
      seized: form.seizureRows.length,
      samples: form.samplesDrawn === 'yes' ? form.sampleRows.length : 0,
    };
  }, [form]);

  const sectionProgress = useMemo(() => ({
    1: { done: [form.inspectionDate, form.dealerName].filter((v) => v.trim()).length + ([form.licenceNo, form.sellingPointDoorNo, form.storagePointDoorNo].every((v) => v.trim()) ? 1 : 0) + [form.premisesSameAsLicence, form.licenceFormIII, form.licenceDisplayed].filter((f) => f.status !== '').length, total: 6 },
    2: { done: [form.stockPriceBoard, form.stockReportUpdated, form.stockBalanceTallied].filter((f) => f.status !== '').length, total: 3 },
    3: { done: [form.sellingUnlicensed, form.licenceOnInvoices, form.purchaserSignature, form.purchaseAuthorized].filter((f) => f.status !== '').length, total: 4 },
    4: { done: [form.registerCertificate, form.storedAsPerAct, form.expiredSegregated, form.stockReportsRegular].filter((f) => f.status !== '').length, total: 4 },
    5: { done: [form.detained, form.majorOffenceCommitted].filter((s) => s !== '').length, total: 2 },
    6: { done: (form.samplesDrawn !== '' ? 1 : 0) + (form.remarks.trim() ? 1 : 0), total: 2 },
  }), [form]);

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
      form.inspectionDate ? `Insecticide Dealer Inspection on ${form.inspectionDate}` : '',
      summary.no > 0 ? `${summary.no} non-compliance item(s) observed` : '',
      form.remarks?.trim() || '',
    ].filter(Boolean);

    setChainedInspectionHandoff({
      targetAction,
      commodity: 'pesticide',
      prefill: {
        sourceKind: 'inspection',
        sourceId: `pest-insp-${Date.now()}`,
        sourceLabel: `Pesticide Inspection (${form.inspectionDate || localTodayDate()})`,
        commodity: 'pesticide',
        firmName: form.dealerName,
        dealerName: form.licenceHolderName || form.dealerName,
        dealerAddress: form.sellingPointDoorNo || form.storagePointDoorNo || '',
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
    <InspectionTheme tone="amber">
    <div className={`${embedded ? 'min-h-0' : 'min-h-screen'} bg-gradient-to-br from-amber-50 via-orange-50 to-yellow-50 dark:from-slate-950 dark:via-amber-950 dark:to-orange-950 pb-10`}>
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
      <header className="relative flex shrink-0 items-start justify-between gap-3 border-b border-amber-100/60 bg-gradient-to-r from-amber-50 via-white to-yellow-50 px-4 py-4 sm:px-6 dark:border-amber-900/50 dark:from-amber-950/70 dark:via-slate-900 dark:to-yellow-950/60">
        <div className="relative flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-lg shadow-amber-500/25">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-700/80 dark:text-amber-400">Insecticide inspection</p>
            <h2 className="max-w-full whitespace-normal text-base font-black leading-tight text-slate-900 dark:text-white sm:text-lg">Pesticide dealer inspection form</h2>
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
          <ActionButton size="sm" onClick={saveDraft} icon={Save} tone="amber">Save Draft</ActionButton>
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
          <Section id={1} title="Dealer, License and Premises" subtitle="Items 1 to 6" open={openSections[1]} onToggle={toggleSection} progress={sectionProgress[1]}>
            <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="1. Date of inspection" type="date" value={form.inspectionDate} onChange={(v) => set('inspectionDate', v)} required error={fieldErrors.inspectionDate} />
              <Field label="2. Name of the Dealer/Firm" value={form.dealerName} onChange={(v) => set('dealerName', v)} placeholder="Dealer / firm name" required error={fieldErrors.dealerName} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="3. License No" value={form.licenceNo} onChange={(v) => set('licenceNo', v)} placeholder="License number" />
            </div>
            <div className="grid gap-3">
              <Field label="3(a). Sale point address" textarea value={form.sellingPointDoorNo} onChange={(v) => { set('sellingPointDoorNo', v); if (sameStorageAsSale) set('storagePointDoorNo', v); }} placeholder="D.no, Village, Mandal" />
              <label className="-my-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={sameStorageAsSale}
                  onChange={(e) => {
                    setSameStorageAsSale(e.target.checked);
                    if (e.target.checked) set('storagePointDoorNo', form.sellingPointDoorNo);
                  }}
                  className="h-4 w-4 shrink-0 cursor-pointer accent-amber-600"
                />
                Same as sale point address
              </label>
              <Field label="3(b). Storage point address" textarea value={form.storagePointDoorNo} onChange={(v) => { set('storagePointDoorNo', v); if (sameStorageAsSale) setSameStorageAsSale(false); }} placeholder="D.no, Village, Mandal" />
            </div>
            <StatusInput label="4. Whether the sale and stock premises are the same as those mentioned in the license" field={form.premisesSameAsLicence} onChange={(p) => setStatus('premisesSameAsLicence', p)} remarksWhen="no" />
            <StatusInput label="5. Whether the License is in Form III" field={form.licenceFormIII} onChange={(p) => setStatus('licenceFormIII', p)} remarksWhen="no" />
            <StatusInput label="6. Whether the license is displayed or not" field={form.licenceDisplayed} onChange={(p) => setStatus('licenceDisplayed', p)} remarksWhen="no" />
          </Section>

          <Section id={2} title="Stock Verification" subtitle="Items 7 to 9" open={openSections[2]} onToggle={toggleSection} progress={sectionProgress[2]}>
            <StatusInput label="7. Whether stock board and price list are exhibited" field={form.stockPriceBoard} onChange={(p) => setStatus('stockPriceBoard', p)} remarksWhen="no" />
            <StatusInput label="8. Whether the stock report is updated or not" field={form.stockReportUpdated} onChange={(p) => setStatus('stockReportUpdated', p)} remarksWhen="no" />
            <StatusInput label="9. Whether the stock balance is tallied with the stock register or not? If not, enclose the variation statement" field={form.stockBalanceTallied} onChange={(p) => setStatus('stockBalanceTallied', p)} remarksWhen="never" />
            {form.stockBalanceTallied.status === 'no' && (
              <RowTable<VariationRow>
                title="Variation statement"
                rows={form.variationRows}
                onChange={(rows) => set('variationRows', rows)}
                empty={emptyVariation}
                addLabel="Add product"
                columns={[
                  { key: 'productName', label: 'Trade name' },
                  { key: 'brandName', label: 'Technical name', suggestions: PESTICIDE_TECHNICAL_SUGGESTIONS, placeholder: 'Type technical name...' },
                  { key: 'batchNumber', label: 'Batch number' },
                  { key: 'bookStock', label: 'Register stock' },
                  { key: 'physicalStock', label: 'Physical stock' },
                  { key: 'variation', label: 'Variation', compute: (r) => {
                    const physical = parseFloat(r.physicalStock);
                    const book = parseFloat(r.bookStock);
                    if (Number.isNaN(physical) || Number.isNaN(book)) return '';
                    return String(physical - book);
                  }, dependsOn: ['physicalStock', 'bookStock'] },
                  { key: 'remarks', label: 'Remarks' },
                ]}
              />
            )}
          </Section>

          <Section id={3} title="Compliance Verification" subtitle="Items 10 to 13" open={openSections[3]} onToggle={toggleSection} progress={sectionProgress[3]}>
            <StatusInput label="10. Whether the dealer is selling insecticides other than those included in the license (PC's)" field={form.sellingUnlicensed} onChange={(p) => setStatus('sellingUnlicensed', p)} remarksWhen="yes" />
            <StatusInput label="11. Whether the license number is mentioned on the sales invoices/cash memos or not" field={form.licenceOnInvoices} onChange={(p) => setStatus('licenceOnInvoices', p)} remarksWhen="no" />
            <StatusInput label="12. Whether the bills are being issued to the farmer duly mentioning name of insecticide, batch number, expiry & farmer signature" field={form.purchaserSignature} onChange={(p) => setStatus('purchaserSignature', p)} remarksWhen="no" />
            <StatusInput label="13. Whether the dealer is purchasing stocks from approved and authorized sources (PC) or not (Verify Purchase invoices)" field={form.purchaseAuthorized} onChange={(p) => setStatus('purchaseAuthorized', p)} remarksWhen="no" />
          </Section>

          <Section id={4} title="Records, Storage and Reporting" subtitle="Items 14 to 17" open={openSections[4]} onToggle={toggleSection} progress={sectionProgress[4]}>
            <StatusInput label="14. Whether the dealer has obtained a certificate confirming the pages in the stock register and sale bill books or not" field={form.registerCertificate} onChange={(p) => setStatus('registerCertificate', p)} remarksWhen="no" />
            <StatusInput label="15. Whether the pesticides are stored according to the provisions of the Insecticides Act and the Insecticides Rules" field={form.storedAsPerAct} onChange={(p) => setStatus('storedAsPerAct', p)} remarksWhen="no" />
            <StatusInput label="16. Whether expired chemicals are segregated or not" field={form.expiredSegregated} onChange={(p) => setStatus('expiredSegregated', p)} remarksWhen="no" />
            <StatusInput label="17. Whether the dealer is sending stock reports regularly to the Licensing officer or not" field={form.stockReportsRegular} onChange={(p) => { setStatus('stockReportsRegular', p); if (p.status && p.status !== 'no') set('formDFailedSince', ''); }} remarksWhen="no" remarksLabel="Remarks" extra={form.stockReportsRegular.status === 'no' ? (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold tracking-wide text-slate-500 dark:text-slate-400">If no, since when has the dealer failed to submit Form D</span>
                  {form.formDFailedSince ? (
                    <DateClearButton onClick={() => set('formDFailedSince', '')} />
                  ) : null}
                </div>
                <div className="sm:w-44">
                  <input type="date" value={form.formDFailedSince} onChange={(e) => set('formDFailedSince', e.target.value)} className={`${inputClass} w-full`} />
                </div>
              </div>
            ) : null} />
          </Section>

          <Section id={5} title="Detention and Seizure" subtitle="Items 18 and 19" open={openSections[5]} onToggle={toggleSection} progress={sectionProgress[5]}>
            <div>
              <p className="mb-1 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">18. Whether any stocks are detained for rectifiable violations</p>
              <StatusButtons value={form.detained} onChange={(v) => set('detained', v)} />
            </div>
            {form.detained === 'yes' && (
              <>
                <RowTable<DetainedRow>
                  title="Stocks detained for rectifiable violations"
                  rows={form.detentionRows}
                  onChange={(rows) => set('detentionRows', rows)}
                  empty={emptyDetained}
                  addLabel="Add stock"
                  columns={[
                    { key: 'productName', label: 'Trade name' },
                    { key: 'brandName', label: 'Technical name', suggestions: PESTICIDE_TECHNICAL_SUGGESTIONS, placeholder: 'Type technical name...' },
                    { key: 'manufacturer', label: 'Manufacturer', suggestions: PESTICIDE_MANUFACTURER_SUGGESTIONS, placeholder: 'Type manufacturer...' },
                    { key: 'batchNumber', label: 'Batch number' },
                    { key: 'quantity', label: 'Quantity' },
                    { key: 'detentionReason', label: 'Reason for detention' },
                  ]}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nature of rectifiable violation" value={form.rectifiableNature} onChange={(v) => set('rectifiableNature', v)} placeholder="Nature of violation" />
                </div>
              </>
            )}
            <div>
              <p className="mb-1 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">19. Whether any major offences have been committed (give details of seizure of stocks)</p>
              <StatusButtons value={form.majorOffenceCommitted} onChange={(v) => set('majorOffenceCommitted', v)} />
            </div>
            {form.majorOffenceCommitted === 'yes' && (
              <>
                <RowTable<SeizureRow>
                  title="Details of seizure of stocks"
                  rows={form.seizureRows}
                  onChange={(rows) => set('seizureRows', rows)}
                  empty={emptySeizure}
                  addLabel="Add seized stock"
                  columns={[
                    { key: 'productName', label: 'Trade name' },
                    { key: 'brandName', label: 'Technical name', suggestions: PESTICIDE_TECHNICAL_SUGGESTIONS, placeholder: 'Type technical name...' },
                    { key: 'manufacturer', label: 'Manufacturer', suggestions: PESTICIDE_MANUFACTURER_SUGGESTIONS, placeholder: 'Type manufacturer...' },
                    { key: 'batchNumber', label: 'Batch number' },
                    { key: 'quantity', label: 'Quantity' },
                    { key: 'value', label: 'Value' },
                    { key: 'reason', label: 'Reason for seizure' },
                  ]}
                />
              </>
            )}
          </Section>

          <Section id={6} title="Samples and Remarks" subtitle="Items 20 and 21" open={openSections[6]} onToggle={toggleSection} progress={sectionProgress[6]}>
            <div>
              <p className="mb-1 text-xs font-black tracking-wide text-slate-600 dark:text-slate-300">20. Details of sample drawn</p>
              <StatusButtons value={form.samplesDrawn} onChange={(v) => set('samplesDrawn', v)} />
            </div>
            {form.samplesDrawn === 'yes' && (
              <>
                <RowTable<SampleRow>
                  title="Sample details"
                  rows={form.sampleRows}
                  onChange={(rows) => set('sampleRows', rows)}
                  empty={emptySample}
                  addLabel="Add sample"
                  columns={[
                    { key: 'tradeName', label: 'Trade name' },
                    { key: 'technicalName', label: 'Technical name', suggestions: PESTICIDE_TECHNICAL_SUGGESTIONS, placeholder: 'Type technical name...' },
                    { key: 'sampleCode', label: 'Sample code' },
                    { key: 'batchNumber', label: 'Batch no.' },
                    { key: 'quantity', label: 'Quantity' },
                    { key: 'manufacturer', label: 'Manufactured By', suggestions: PESTICIDE_MANUFACTURER_SUGGESTIONS, placeholder: 'Type manufacturer...' },
                  ]}
                />
              </>
            )}
            <Field label="21. Remarks" textarea value={form.remarks} onChange={(v) => set('remarks', v)} placeholder="Enter additional observations or remarks..." />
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
            { label: 'Seized', value: summary.seized },
            { label: 'Samples', value: summary.samples },
          ]}
          actions={
            <>
              <ActionButton size="sm" onClick={openPreview} icon={Eye} tone="white">Preview</ActionButton>
              <ExportMenu tone="amber" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
            </>
          }
        />

        <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/50 p-4 dark:border-amber-900/50 dark:bg-amber-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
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
              <ActionButton onClick={exportDrafts} icon={FileDown} tone="amber" disabled={!drafts.length} size="sm">Export</ActionButton>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={draftsSearch}
                onChange={(event) => setDraftsSearch(event.target.value)}
                placeholder="Search saved inspections"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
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
                          <ActionButton onClick={() => loadDraft(draft)} tone="amber" size="sm">Edit</ActionButton>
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
            <ExportMenu tone="amber" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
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
  const items: string[][] = [
    ['1', 'Date of inspection', formatDate(form.inspectionDate)],
    ['2', 'Name of the Dealer/Firm', form.dealerName || '-'],
    ['3', 'License No', form.licenceNo || '-'],
    ['3(a)', 'Sale point address', form.sellingPointDoorNo || '-'],
    ['3(b)', 'Storage point address', form.storagePointDoorNo || '-'],
    ['4', 'Whether the sale and stock premises are the same as those mentioned in the license', statusText(form.premisesSameAsLicence)],
    ['5', 'Whether the License is in Form III', statusText(form.licenceFormIII)],
    ['6', 'Whether the license is displayed or not', statusText(form.licenceDisplayed)],
    ['7', 'Whether stock board and price list are exhibited', statusText(form.stockPriceBoard)],
    ['8', 'Whether the stock report is updated or not', statusText(form.stockReportUpdated)],
    ['9', 'Whether the stock balance is tallied with the stock register or not? If not, enclose the variation statement', `${statusText(form.stockBalanceTallied)}${form.stockBalanceTallied.status === 'no' && form.variationRows.length ? `\n${listOrNil(form.variationRows, 'variation(s)')}` : ''}`],
    ['10', "Whether the dealer is selling insecticides other than those included in the license (PC's)", statusText(form.sellingUnlicensed)],
    ['11', 'Whether the license number is mentioned on the sales invoices/cash memos or not', statusText(form.licenceOnInvoices)],
    ['12', 'Whether the bills are being issued to the farmer duly mentioning name of insecticide, batch number, expiry & farmer signature', statusText(form.purchaserSignature)],
    ['13', 'Whether the dealer is purchasing stocks from approved and authorized sources (PC) or not (Verify Purchase invoices)', statusText(form.purchaseAuthorized)],
    ['14', 'Whether the dealer has obtained a certificate confirming the pages in the stock register and sale bill books or not', statusText(form.registerCertificate)],
    ['15', 'Whether the pesticides are stored according to the provisions of the Insecticides Act and the Insecticides Rules', statusText(form.storedAsPerAct)],
    ['16', 'Whether expired chemicals are segregated or not', statusText(form.expiredSegregated)],
    ['17', 'Whether the dealer is sending stock reports regularly to the Licensing officer or not', [statusText(form.stockReportsRegular), form.stockReportsRegular.status === 'no' && form.formDFailedSince ? `Failed to submit Form D since ${formatDate(form.formDFailedSince)}` : ''].filter(Boolean).join(' - ')],
    ['18', 'Whether any stocks are detained for rectifiable violations', `${toggleText(form.detained, form.detentionRows, 'stock(s) detained')}${form.detained === 'yes' && form.rectifiableNature.trim() ? `\nNature: ${form.rectifiableNature.trim()}` : ''}`],
    ['19', 'Whether any major offences have been committed (give details of seizure of stocks)', form.majorOffenceCommitted === 'yes' ? (form.seizureRows.length ? `${form.seizureRows.length} seized stock(s)` : 'Yes') : form.majorOffenceCommitted === 'no' ? 'No' : form.majorOffenceCommitted === 'na' ? 'N/A' : '-'],
    ['20', 'Details of sample drawn', toggleText(form.samplesDrawn, form.sampleRows, 'sample(s)')],
    ['21', 'Remarks', form.remarks.trim() || '-'],
  ];

  const subTables: PdfSubTable[] = [];
  if (form.stockBalanceTallied.status === 'no' && form.variationRows.length) {
    subTables.push({
      title: 'Annexure - Variation statement (Item 9)',
      head: ['Sl. No.', 'Trade name', 'Technical name', 'Batch number', 'Register stock', 'Physical stock', 'Variation', 'Remarks'],
      body: form.variationRows.map((r, i) => [String(i + 1), r.productName, r.brandName, r.batchNumber, r.bookStock, r.physicalStock, r.variation, r.remarks]),
    });
  }
  if (form.detained === 'yes' && form.detentionRows.length) {
    subTables.push({
      title: 'Annexure - Details of stocks detained for rectifiable violations (Item 18)',
      head: ['Sl. No.', 'Trade name', 'Technical name', 'Manufacturer', 'Batch number', 'Quantity', 'Reason for detention'],
      body: form.detentionRows.map((r, i) => [String(i + 1), r.productName, r.brandName, r.manufacturer, r.batchNumber, r.quantity, r.detentionReason]),
    });
  }
  if (form.majorOffenceCommitted === 'yes' && form.seizureRows.length) {
    subTables.push({
      title: 'Annexure - Details of seizure of stocks (Item 19)',
      head: ['Sl. No.', 'Trade name', 'Technical name', 'Manufacturer', 'Batch number', 'Quantity', 'Value', 'Reason for seizure'],
      body: form.seizureRows.map((r, i) => [String(i + 1), r.productName, r.brandName, r.manufacturer, r.batchNumber, r.quantity, r.value, r.reason]),
    });
  }
  if (form.samplesDrawn === 'yes' && form.sampleRows.length) {
    subTables.push({
      title: 'Item 20 - Insecticide samples drawn',
      head: ['Sl. No.', 'Trade name', 'Technical name', 'Sample code', 'Batch no.', 'Quantity', 'Manufactured By'],
      body: form.sampleRows.map((r, i) => [String(i + 1), r.tradeName, r.technicalName, r.sampleCode, r.batchNumber, r.quantity, r.manufacturer]),
    });
  }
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
  const pdfTitle = 'Insecticide Dealer Inspection Report';
  doc.text(pdfTitle, pageWidth / 2, 16, { align: 'center' });
  const pdfTitleWidth = doc.getTextWidth(pdfTitle);
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(0.4);
  doc.line(pageWidth / 2 - pdfTitleWidth / 2, 18, pageWidth / 2 + pdfTitleWidth / 2, 18);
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
  const dealerLabel = 'Signature of dealer';
  const dealerWidth = doc.getTextWidth(dealerLabel);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.line(margin, signatureY - 4.5, margin + dealerWidth, signatureY - 4.5);
  doc.text(dealerLabel, margin, signatureY);
  const dealerCenterX = margin + dealerWidth / 2;
  const signatureLabel = 'Signature of Insecticide Inspector';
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
      <h3 className="mb-3 text-center text-base font-black">Insecticide Dealer Inspection Report</h3>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-amber-50 dark:bg-amber-950/40">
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
          <p className="signature-label">Signature of dealer</p>
          {form.dealerName.trim() && <p className="signature-name">({form.dealerName.trim()})</p>}
        </div>
        <div className="signature-block signature-right">
          <p className="signature-label">Signature of Insecticide Inspector</p>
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

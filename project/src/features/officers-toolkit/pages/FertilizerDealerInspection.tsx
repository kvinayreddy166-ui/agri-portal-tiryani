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
import { ActionButton, ExportMenu, Field, InspectionSummaryBar, InspectionTheme, Modal, RowTable, Section, StatusInput, useInputClass } from '../inspection/ui';
import { FERTILIZER_COMPANY_SUGGESTIONS, FERTILIZER_GRADE_SUGGESTIONS } from '../inspection/statutorySuggestions';
import { emptyStatus, formatDate, listOrNil, statusText } from '../inspection/types';
import type { DraftRecord as DraftRecordBase, PdfSubTable, StatusField } from '../inspection/types';
import { exportDraftsFile, loadPersistedDrafts, loadPersistedForm, persistDraftRecords, savePersistedForm } from '../inspection/persistence';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { confirmDiscardIfDirty, useDirtyGuard } from '../inspection/useDirtyGuard';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../hooks/useOfficerJurisdictionAutofill';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import type { Dealer } from '../../../shared/types/database';

type DiscrepancyRow = { product: string; registerBalance: string; eposBalance: string; physicalBalance: string; difference: string; remarks: string };
type SampleRow = { product: string; dealerImporter: string; batchNo: string; quantity: string; sampleDetails: string };
type SeizureRow = { fertilizer: string; batchLotNo: string; quantitySeized: string; reasonViolation: string; seizureMemo: string };
type DetentionRow = { fertilizer: string; batchLotNo: string; quantity: string; reasonDetention: string; detentionMemo: string };
type PurchaseInvoiceRow = { supplierName: string; invoiceNo: string; invoiceDate: string; product: string; quantity: string; remarks: string };

type StockRow = { product: string; currentStock: string };

interface InspectionForm {
  inspectionDate: string;
  dealerName: string;
  licenceNo: string;
  licenceValidUpTo: string;
  salePointAddress: string;
  storagePointAddress: string;

  mfmsId: string;
  eCompanyName: string;
  qrCodeNo: string;
  paymentAggregator: string;
  vpa: string;
  includeMfmsDetails: boolean;
  premisesSameAsLicence: StatusField;

  groundBalance: StatusField;
  discrepancyRows: DiscrepancyRow[];
  stockRegisterUpdated: StatusField;
  registerPagesCertificate: StatusField;
  licenceNoOnInvoices: StatusField;
  biofertilizersAuthorized: StatusField;
  purchasesFromApprovedSources: StatusField;
  purchaseInvoiceRows: PurchaseInvoiceRow[];
  priceListExhibited: StatusField;
  certificateDisplayed: StatusField;
  sellingOtherThanFormO: StatusField;
  billsIssuedWithBatch: StatusField;
  purchaserSignatureOnBills: StatusField;
  stocksStoredAsPerAct: StatusField;
  reportsSubmitted: StatusField;
  formDFailedSince: string;
  stockDetained: StatusField;
  detentionRows: DetentionRow[];
  seizureRows: SeizureRow[];
  majorOffences: StatusField;
  sampleRows: SampleRow[];
  stockRows: StockRow[];
  stockUnit: string;
  remarks: string;
  inspectorName: string;
  inspectorDesignation: string;
  inspectorOffice: string;
}

type DraftRecord = DraftRecordBase<InspectionForm>;

const FORM_KEY = 'tiryani-fertilizer-inspection-form';
const DRAFTS_KEY = 'tiryani-fertilizer-inspection-drafts';

const UNIT_OPTIONS = ['Bags', 'MTs'];
const DESIGNATION_OPTIONS = [
  'Mandal Agriculture Officer & Fertilizer Inspector',
  'Asst. Director of Agriculture & Fertilizer Inspector',
  'District Agriculture Officer & Fertilizer Inspector',
];

const emptyDiscrepancy = (): DiscrepancyRow => ({ product: '', registerBalance: '', eposBalance: '', physicalBalance: '', difference: '', remarks: '' });
const emptySample = (): SampleRow => ({ product: '', dealerImporter: '', batchNo: '', quantity: '', sampleDetails: '' });
const emptySeizure = (): SeizureRow => ({ fertilizer: '', batchLotNo: '', quantitySeized: '', reasonViolation: '', seizureMemo: '' });
const emptyDetention = (): DetentionRow => ({ fertilizer: '', batchLotNo: '', quantity: '', reasonDetention: '', detentionMemo: '' });
const emptyPurchaseInvoice = (): PurchaseInvoiceRow => ({ supplierName: '', invoiceNo: '', invoiceDate: '', product: '', quantity: '', remarks: '' });

const STOCK_PRODUCTS = ['Urea', 'DAP', 'MOP', 'SSP', 'Complex'];
const emptyStockRow = (product: string): StockRow => ({ product, currentStock: '' });

const initialForm = (): InspectionForm => ({
  inspectionDate: localTodayDate(),
  dealerName: '',
  licenceNo: '',
  licenceValidUpTo: '',
  salePointAddress: '',
  storagePointAddress: '',
  mfmsId: '',
  eCompanyName: '',
  qrCodeNo: '',
  paymentAggregator: '',
  vpa: '',
  includeMfmsDetails: true,
  premisesSameAsLicence: emptyStatus(),
  groundBalance: emptyStatus(),
  discrepancyRows: [],
  stockRegisterUpdated: emptyStatus(),
  registerPagesCertificate: emptyStatus(),
  licenceNoOnInvoices: emptyStatus(),
  biofertilizersAuthorized: emptyStatus(),
  purchasesFromApprovedSources: emptyStatus(),
  purchaseInvoiceRows: [],
  priceListExhibited: emptyStatus(),
  certificateDisplayed: emptyStatus(),
  sellingOtherThanFormO: emptyStatus(),
  billsIssuedWithBatch: emptyStatus(),
  purchaserSignatureOnBills: emptyStatus(),
  stocksStoredAsPerAct: emptyStatus(),
  reportsSubmitted: emptyStatus(),
  formDFailedSince: '',
  stockDetained: emptyStatus(),
  detentionRows: [],
  seizureRows: [],
  majorOffences: emptyStatus(),
  sampleRows: [],
  stockRows: STOCK_PRODUCTS.map((p) => emptyStockRow(p)),
  stockUnit: 'Bags',
  remarks: '',
  inspectorName: '',
  inspectorDesignation: '',
  inspectorOffice: '',
});

/** Normalizes persisted data — stock rows always align with STOCK_PRODUCTS order. */
function migrateForm(parsed: Partial<InspectionForm>): Partial<InspectionForm> {
  return {
    ...parsed,
    sampleRows: (parsed.sampleRows ?? []).map((r) => ({ ...emptySample(), ...r })),
    stockRows: STOCK_PRODUCTS.map((p, i) => ({ product: p, currentStock: parsed.stockRows?.[i]?.currentStock ?? '' })),
  };
}

export function FertilizerDealerInspection({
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
  const [sameStorageAsSale, setSameStorageAsSale] = useState(false);
  const [openSections, setOpenSections] = useState<Record<number, boolean>>({ 1: false, 2: false, 3: false, 4: false, 5: false, 6: false, 7: false, 8: false });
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
  const { dealers: directoryDealers } = useDealers('fertilizer');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    const address = dealerAddressLine(dealer);
    set('dealerName', dealer.dealer_name);
    set('licenceNo', dealer.license_number);
    set('licenceValidUpTo', dealer.expiry_date || '');
    set('salePointAddress', address);
  };
  const setStatus = (key: keyof InspectionForm, patch: Partial<StatusField>) => {
    setDirty(true);
    setForm((current) => ({ ...current, [key]: { ...(current[key] as StatusField), ...patch } }));
  };
  const toggleSection = (id: number) => setOpenSections((current) => ({ ...current, [id]: !current[id] }));
  const itemNo = (n: number) => (form.includeMfmsDetails ? n : n - 5);

  const validate = () => {
    const errors: Record<string, string> = {};
    if (!form.inspectionDate?.trim()) errors.inspectionDate = 'Please enter the date of inspection.';
    if (!form.dealerName?.trim()) errors.dealerName = 'Please enter the name of the dealer / distributor.';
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
    void OfficerCloudSyncService.syncInspection('fertilizer', record as unknown as Record<string, unknown>);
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
        if (draft?.issuedAt) void OfficerCloudSyncService.deleteInspectionRecord('fertilizer', id);
        if (activeDraftId === id) setActiveDraftId(null);
        showDeleted('Draft deleted');
      },
    });
  };

  const exportDrafts = () => {
    exportDraftsFile('fertilizer', drafts, `fertilizer-inspection-drafts-${localTodayDate()}.json`);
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
      const { items, subTables } = buildRows(form, stockTotal);
      const excelFileName = `Fertilizer_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.xlsx`;
      const excelBlob = await exportInspectionExcel({
        title: 'Fertilizer Dealer Inspection Report',
        items,
        subTables,
        dealerLabel: 'Signature of dealer and seal',
        dealerName: form.dealerName,
        inspectorLabel: 'Signature of fertilizer inspector and seal',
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
      const filename = `Fertilizer_Dealer_Inspection_${(form.dealerName || 'Dealer').replace(/[^a-z0-9]+/gi, '_')}_${form.inspectionDate || localTodayDate()}.pdf`;
      const pdfBlob = doc.output('blob');
      doc.save(filename);

      await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfBlob, {
        filename,
        documentCategory: 'inspection',
        documentNumber: form.licenceNo || undefined,
        documentDate: form.inspectionDate || localTodayDate(),
        sourceModule: 'fertilizer_dealer_inspection',
        fileFormat: 'pdf',
        metadata: {
          id: issuedId,
          dealerName: form.dealerName,
          licenceNo: form.licenceNo,
          mfmsId: form.mfmsId,
          inspectionDate: form.inspectionDate,
        },
      });

      showSuccess('PDF downloaded', filename, 8000, createOpenDownloadAction({ blob: pdfBlob, filename, mimeType: 'application/pdf' }));
    } catch (error) {
      console.error('PDF generation failed:', error);
      setError('PDF could not be generated. Please check your connection and try again.');
    }
  };

  const stockTotal = useMemo(() => form.stockRows.reduce((acc, r) => acc + (parseFloat(r.currentStock) || 0), 0), [form.stockRows]);

  const summary = useMemo(() => {
    const statusFields: StatusField[] = [
      form.premisesSameAsLicence, form.groundBalance, form.stockRegisterUpdated, form.registerPagesCertificate, form.licenceNoOnInvoices, form.biofertilizersAuthorized,
      form.purchasesFromApprovedSources, form.priceListExhibited, form.certificateDisplayed, form.sellingOtherThanFormO, form.billsIssuedWithBatch, form.purchaserSignatureOnBills,
      form.stocksStoredAsPerAct, form.reportsSubmitted, form.stockDetained, form.majorOffences,
    ];
    const textDone = [
      form.inspectionDate, form.dealerName, form.licenceNo || form.salePointAddress || form.storagePointAddress,
      ...(form.includeMfmsDetails ? [form.mfmsId, form.eCompanyName, form.qrCodeNo, form.paymentAggregator, form.vpa] : []),
    ].filter((v) => v.trim()).length;
    const statusDone = statusFields.filter((f) => f.status !== '').length;
    const samplesDone = form.sampleRows.length ? 1 : 0;
    const remarksDone = form.remarks.trim() ? 1 : 0;
    const all = statusFields.map((f) => f.status);
    return {
      total: form.includeMfmsDetails ? 26 : 21,
      completed: textDone + statusDone + samplesDone + remarksDone,
      yes: all.filter((s) => s === 'yes').length,
      no: all.filter((s) => s === 'no').length,
      na: all.filter((s) => s === 'na').length,
      discrepancies: form.discrepancyRows.length,
      invoices: form.purchaseInvoiceRows.length,
      detained: form.detentionRows.length,
      seized: form.seizureRows.length,
      samples: form.sampleRows.length,
    };
  }, [form]);

  const sectionProgress = useMemo(() => ({
    1: { done: [form.inspectionDate, form.dealerName, form.licenceNo || form.salePointAddress || form.storagePointAddress].filter((v) => v.trim()).length + (form.premisesSameAsLicence.status !== '' ? 1 : 0), total: 4 },
    2: { done: [form.mfmsId, form.eCompanyName, form.qrCodeNo, form.paymentAggregator, form.vpa].filter((v) => v.trim()).length, total: 5 },
    3: { done: [form.certificateDisplayed, form.priceListExhibited, form.licenceNoOnInvoices, form.sellingOtherThanFormO, form.biofertilizersAuthorized].filter((f) => f.status !== '').length, total: 5 },
    4: { done: [form.registerPagesCertificate, form.stockRegisterUpdated, form.groundBalance, form.purchasesFromApprovedSources, form.billsIssuedWithBatch, form.purchaserSignatureOnBills].filter((f) => f.status !== '').length, total: 6 },
    5: { done: [form.stocksStoredAsPerAct, form.reportsSubmitted].filter((f) => f.status !== '').length, total: 2 },
    6: { done: [form.stockDetained, form.majorOffences].filter((f) => f.status !== '').length + (form.sampleRows.length ? 1 : 0), total: 3 },
    7: { done: form.remarks.trim() ? 1 : 0, total: 1 },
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
      form.inspectionDate ? `Fertilizer Dealer Inspection on ${form.inspectionDate}` : '',
      summary.no > 0 ? `${summary.no} non-compliance item(s) observed` : '',
      form.remarks?.trim() || '',
    ].filter(Boolean);

    setChainedInspectionHandoff({
      targetAction,
      commodity: 'fertilizer',
      prefill: {
        sourceKind: 'inspection',
        sourceId: `fert-insp-${Date.now()}`,
        sourceLabel: `Fertilizer Inspection (${form.inspectionDate || localTodayDate()})`,
        commodity: 'fertilizer',
        firmName: form.dealerName,
        dealerName: form.dealerName,
        dealerAddress: form.salePointAddress || form.storagePointAddress || '',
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
    <InspectionTheme tone="sky">
    <div className={`${embedded ? 'min-h-0' : 'min-h-screen'} bg-gradient-to-br from-sky-50 via-blue-50 to-cyan-50 dark:from-slate-950 dark:via-blue-950 dark:to-cyan-950 pb-10`}>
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
      <header className="relative flex shrink-0 items-start justify-between gap-3 border-b border-blue-100/60 bg-gradient-to-r from-blue-50 via-white to-sky-50 px-4 py-4 sm:px-6 dark:border-blue-900/50 dark:from-blue-950/70 dark:via-slate-900 dark:to-sky-950/60">
        <div className="relative flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-sky-600 text-white shadow-lg shadow-blue-500/25">
            <ClipboardCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-black uppercase tracking-widest text-blue-600/80 dark:text-blue-400">Fertilizer inspection</p>
            <h2 className="max-w-full whitespace-normal text-base font-black leading-tight text-slate-900 dark:text-white sm:text-lg">Fertilizer dealer inspection form</h2>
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
          <ActionButton size="sm" onClick={saveDraft} icon={Save} tone="sky">Save Draft</ActionButton>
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
          <Section id={1} title="Dealer Details and Premises" subtitle="Items 1 to 4" open={openSections[1]} onToggle={toggleSection} progress={sectionProgress[1]}>
            <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="1. Date of inspection" type="date" value={form.inspectionDate} onChange={(v) => set('inspectionDate', v)} required error={fieldErrors.inspectionDate} />
              <Field label="2. Name of the Dealer/Distributor" value={form.dealerName} onChange={(v) => set('dealerName', v)} placeholder="Firm / dealer name" required error={fieldErrors.dealerName} />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">3. License Details</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="3. License number" value={form.licenceNo} onChange={(v) => set('licenceNo', v)} placeholder="License number" />
                <Field label="3(a). Valid up to" type="date" value={form.licenceValidUpTo} onChange={(v) => set('licenceValidUpTo', v)} />
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700 dark:bg-slate-800/40">
              <p className="mb-2 text-xs font-bold text-slate-800 dark:text-slate-100">3. Address</p>
              <div className="grid gap-3">
                <Field label="3(a). Sale point address" textarea value={form.salePointAddress} onChange={(v) => { set('salePointAddress', v); if (sameStorageAsSale) set('storagePointAddress', v); }} placeholder="D.no, Village, Mandal" />
                <label className="-my-1 inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={sameStorageAsSale}
                    onChange={(e) => {
                      setSameStorageAsSale(e.target.checked);
                      if (e.target.checked) set('storagePointAddress', form.salePointAddress);
                    }}
                    className="h-4 w-4 shrink-0 cursor-pointer accent-sky-600"
                  />
                  Same as sale point address
                </label>
                <Field label="3(b). Storage point address" textarea value={form.storagePointAddress} onChange={(v) => { set('storagePointAddress', v); if (sameStorageAsSale) setSameStorageAsSale(false); }} placeholder="D.no, Village, Mandal" />
              </div>
            </div>
            <StatusInput label="4. Whether the sale and stock premises are the same as those mentioned in the license" field={form.premisesSameAsLicence} onChange={(p) => setStatus('premisesSameAsLicence', p)} remarksWhen="no" />
          </Section>

          <Section id={2} title="mFMS and Digital Details" subtitle={form.includeMfmsDetails ? 'Items 5 to 9 · Optional' : 'Items 5 to 9 · Disabled — excluded from report'} open={openSections[2]} onToggle={toggleSection} progress={form.includeMfmsDetails ? sectionProgress[2] : undefined}>
            <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800/40 dark:text-slate-100">
              <input
                type="checkbox"
                checked={form.includeMfmsDetails}
                onChange={(e) => set('includeMfmsDetails', e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-sky-600"
              />
              Include mFMS and digital details (items 5-9) in this inspection
            </label>
            {form.includeMfmsDetails ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="5. mFMS ID number" value={form.mfmsId} onChange={(v) => set('mfmsId', v)} placeholder="mFMS ID" />
                <Field label="6. e-Company name" value={form.eCompanyName} onChange={(v) => set('eCompanyName', v)} placeholder="e-Company name" />
                <Field label="7. QR code number" value={form.qrCodeNo} onChange={(v) => set('qrCodeNo', v)} placeholder="QR code number" />
                <Field label="8. Payment aggregator" value={form.paymentAggregator} onChange={(v) => set('paymentAggregator', v)} placeholder="Payment aggregator" />
                <Field label="9. Virtual payment address (VPA)" value={form.vpa} onChange={(v) => set('vpa', v)} placeholder="VPA / UPI ID" />
              </div>
            ) : (
              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Items 5-9 are disabled and will not appear in the preview or PDF.</p>
            )}
          </Section>

          <Section id={3} title="License Compliance" subtitle={`Items ${itemNo(10)} to ${itemNo(14)}`} open={openSections[3]} onToggle={toggleSection} progress={sectionProgress[3]}>
            <StatusInput label={`${itemNo(10)}. Whether Certificate of Registration (License) displayed prominently or not`} field={form.certificateDisplayed} onChange={(p) => setStatus('certificateDisplayed', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(11)}. Whether the dealer has exhibited stock board and the price list`} field={form.priceListExhibited} onChange={(p) => setStatus('priceListExhibited', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(12)}. Whether the license number is mentioned on sales invoices/cash memo`} field={form.licenceNoOnInvoices} onChange={(p) => setStatus('licenceNoOnInvoices', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(13)}. Whether the dealer is selling fertilizer other than the fertilizers of Form "O" incorporated in CR`} field={form.sellingOtherThanFormO} onChange={(p) => setStatus('sellingOtherThanFormO', p)} remarksWhen="yes" />
            <StatusInput label={`${itemNo(14)}. Whether biofertilizers, if stocked/sold, are from authorized sources and conform to prescribed specifications and labeling requirements`} field={form.biofertilizersAuthorized} onChange={(p) => setStatus('biofertilizersAuthorized', p)} remarksWhen="no" />
          </Section>

          <Section id={4} title="Registers, Records and Bills" subtitle={`Items ${itemNo(15)} to ${itemNo(20)}`} open={openSections[4]} onToggle={toggleSection} progress={sectionProgress[4]}>
            <StatusInput label={`${itemNo(15)}. Whether dealer has obtained a certificate confirming the pages in Stock Register and Sale Bill Books`} field={form.registerPagesCertificate} onChange={(p) => setStatus('registerPagesCertificate', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(16)}. Whether the Stock Register is updated or not`} field={form.stockRegisterUpdated} onChange={(p) => setStatus('stockRegisterUpdated', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(17)}. Whether the ground balance of stocks tallies with the stock register and ePOS, or whether there is any discrepancy`} field={form.groundBalance} onChange={(p) => setStatus('groundBalance', p)} remarksWhen="no" />
            {form.groundBalance.status === 'no' && (
              <RowTable<DiscrepancyRow>
                title="Discrepancy details"
                rows={form.discrepancyRows}
                onChange={(rows) => set('discrepancyRows', rows.map((r) => {
                  const epos = parseFloat(r.eposBalance);
                  const physical = parseFloat(r.physicalBalance);
                  return { ...r, difference: Number.isNaN(epos) || Number.isNaN(physical) ? '' : String(epos - physical) };
                }))}
                empty={emptyDiscrepancy}
                addLabel="Add discrepancy"
                columns={[
                  { key: 'product', label: 'Fertilizer', suggestions: FERTILIZER_GRADE_SUGGESTIONS, placeholder: 'Type fertilizer grade...' },
                  { key: 'registerBalance', label: 'Register Stock' },
                  { key: 'eposBalance', label: 'ePOS Stock' },
                  { key: 'physicalBalance', label: 'Physical Stock' },
                  { key: 'difference', label: 'Variation', type: 'computed' },
                  { key: 'remarks', label: 'Remarks' },
                ]}
              />
            )}
            <StatusInput label={`${itemNo(18)}. Whether the dealer purchases stocks from approved and authorised sources. Verify the purchase invoices.`} field={form.purchasesFromApprovedSources} onChange={(p) => setStatus('purchasesFromApprovedSources', p)} />
            <RowTable<PurchaseInvoiceRow>
              title="Purchase invoice verification"
              rows={form.purchaseInvoiceRows}
              onChange={(rows) => set('purchaseInvoiceRows', rows)}
              empty={emptyPurchaseInvoice}
              addLabel="Add purchase invoice"
              columns={[
                { key: 'supplierName', label: 'Supplier name', suggestions: FERTILIZER_COMPANY_SUGGESTIONS, placeholder: 'Type supplier / manufacturer...' },
                { key: 'invoiceNo', label: 'Invoice number' },
                { key: 'invoiceDate', label: 'Invoice date' },
                { key: 'product', label: 'Fertilizer product', suggestions: FERTILIZER_GRADE_SUGGESTIONS, placeholder: 'Type fertilizer grade...' },
                { key: 'quantity', label: 'Quantity' },
                { key: 'remarks', label: 'Remarks' },
              ]}
            />
            <StatusInput label={`${itemNo(19)}. Whether bills are being issued to consumers, duly mentioning the batch number and trade name of fertilizers`} field={form.billsIssuedWithBatch} onChange={(p) => setStatus('billsIssuedWithBatch', p)} />
            <StatusInput label={`${itemNo(20)}. Whether signature of purchaser is obtained on Sale Bills or not`} field={form.purchaserSignatureOnBills} onChange={(p) => setStatus('purchaserSignatureOnBills', p)} remarksWhen="no" />
          </Section>

          <Section id={5} title="Storage and Reporting" subtitle={`Items ${itemNo(21)} to ${itemNo(22)}`} open={openSections[5]} onToggle={toggleSection} progress={sectionProgress[5]}>
            <StatusInput label={`${itemNo(21)}. Whether the Fertilizers are stored as per the provisions of FCO 1985`} field={form.stocksStoredAsPerAct} onChange={(p) => setStatus('stocksStoredAsPerAct', p)} remarksWhen="no" />
            <StatusInput label={`${itemNo(22)}. Whether the dealer / distributor / manufacturer is submitting reports regularly to the licensing officer`} field={form.reportsSubmitted} onChange={(p) => { setStatus('reportsSubmitted', p); if (p.status && p.status !== 'no') set('formDFailedSince', ''); }} remarksWhen="no" extra={form.reportsSubmitted.status === 'no' ? (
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

          <Section id={6} title="Detention, Seizure and Samples" subtitle={`Items ${itemNo(23)} to ${itemNo(25)}`} open={openSections[6]} onToggle={toggleSection} progress={sectionProgress[6]}>
            <StatusInput label={`${itemNo(23)}. Any stock is detained for rectifiable violation`} field={form.stockDetained} onChange={(p) => setStatus('stockDetained', p)} />
            {form.stockDetained.status === 'yes' && (
              <RowTable<DetentionRow>
                title="Detention details"
                rows={form.detentionRows}
                onChange={(rows) => set('detentionRows', rows)}
                empty={emptyDetention}
                addLabel="Add detained stock"
                columns={[
                  { key: 'fertilizer', label: 'Fertilizer', suggestions: FERTILIZER_GRADE_SUGGESTIONS, placeholder: 'Type fertilizer grade...' },
                  { key: 'batchLotNo', label: 'Batch / Lot No.' },
                  { key: 'quantity', label: 'Quantity' },
                  { key: 'reasonDetention', label: 'Reason for Detention' },
                  { key: 'detentionMemo', label: 'Detention Memo No. & Date' },
                ]}
              />
            )}
            <StatusInput label={`${itemNo(24)}. Major offences committed, if any (give details of seizure of stocks)`} field={form.majorOffences} onChange={(p) => setStatus('majorOffences', p)} />
            {form.majorOffences.status === 'yes' && (
              <RowTable<SeizureRow>
                title="Stock seized details"
                rows={form.seizureRows}
                onChange={(rows) => set('seizureRows', rows)}
                empty={emptySeizure}
                addLabel="Add seized stock"
                columns={[
                  { key: 'fertilizer', label: 'Fertilizer', suggestions: FERTILIZER_GRADE_SUGGESTIONS, placeholder: 'Type fertilizer grade...' },
                  { key: 'batchLotNo', label: 'Batch / Lot No.' },
                  { key: 'quantitySeized', label: 'Quantity Seized' },
                  { key: 'reasonViolation', label: 'Reason / Violation' },
                  { key: 'seizureMemo', label: 'Seizure Memo No. & Date' },
                ]}
              />
            )}
            <div>
              <p className="mb-1 text-xs font-bold text-slate-800 dark:text-slate-100">{itemNo(25)}. Details of fertilizer samples drawn</p>
              <RowTable<SampleRow>
                title="Samples drawn"
                rows={form.sampleRows}
                onChange={(rows) => set('sampleRows', rows)}
                empty={emptySample}
                addLabel="Add sample"
                columns={[
                  { key: 'product', label: 'Fertilizer', suggestions: FERTILIZER_GRADE_SUGGESTIONS, placeholder: 'Type fertilizer grade...' },
                  { key: 'sampleDetails', label: 'Sample code' },
                  { key: 'batchNo', label: 'Batch / Lot No.' },
                  { key: 'quantity', label: 'Quantity' },
                  { key: 'dealerImporter', label: 'Name of Dealer/Manufacturer/Importer', suggestions: FERTILIZER_COMPANY_SUGGESTIONS, placeholder: 'Type manufacturer / importer...' },
                ]}
              />
            </div>
          </Section>

          <Section id={7} title="Stock Position and Remarks" subtitle={`Current stock as on date of inspection · Item ${itemNo(26)}`} open={openSections[7]} onToggle={toggleSection} progress={sectionProgress[7]}>
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
              Fertilizer stock position as on {formatDate(form.inspectionDate)}
            </p>
            <Field label="Unit" value={form.stockUnit} onChange={(v) => set('stockUnit', v)} options={UNIT_OPTIONS} />
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-slate-300 dark:border-slate-600 text-xs">
                <thead>
                  <tr className="bg-sky-50 dark:bg-sky-950/40">
                    <th className="border border-slate-300 dark:border-slate-600 px-2 py-1 text-left font-bold">S.No.</th>
                    <th className="border border-slate-300 dark:border-slate-600 px-2 py-1 text-left font-bold">Product</th>
                    <th className="border border-slate-300 dark:border-slate-600 px-2 py-1 text-left font-bold">Current stock</th>
                  </tr>
                </thead>
                <tbody>
                  {form.stockRows.map((row, index) => (
                    <tr key={index}>
                      <td className="border border-slate-300 dark:border-slate-600 px-2 py-1 text-center font-semibold">{index + 1}</td>
                      <td className="border border-slate-300 dark:border-slate-600 px-2 py-1 font-semibold">{row.product}</td>
                      <td className="border border-slate-300 dark:border-slate-600 px-2 py-1"><input type="number" value={row.currentStock} onChange={(e) => set('stockRows', form.stockRows.map((r, i) => (i === index ? { ...r, currentStock: e.target.value } : r)))} className="w-full rounded border border-slate-200 dark:border-slate-700 px-1 py-0.5 text-xs" /></td>
                    </tr>
                  ))}
                  <tr className="bg-sky-100 dark:bg-sky-900/40 font-bold">
                    <td className="border border-slate-300 dark:border-slate-600 px-2 py-1 text-center font-bold" colSpan={2}>Total</td>
                    <td className="border border-slate-300 dark:border-slate-600 px-2 py-1 font-bold">{stockTotal || ''}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <Field label={`${itemNo(26)}. Remarks`} textarea value={form.remarks} onChange={(v) => set('remarks', v)} placeholder="Enter overall observations or remarks..." />
          </Section>

        </div>

        <InspectionSummaryBar
          completed={summary.completed}
          total={summary.total}
          stats={[
            { label: 'Yes', value: summary.yes, tone: 'yes' },
            { label: 'No', value: summary.no, tone: 'no' },
            { label: 'N/A', value: summary.na },
            { label: 'Discrepancies', value: summary.discrepancies },
            { label: 'Invoices', value: summary.invoices },
            { label: 'Detained', value: summary.detained },
            { label: 'Seized', value: summary.seized },
            { label: 'Samples', value: summary.samples },
          ]}
          actions={
            <>
              <ActionButton size="sm" onClick={openPreview} icon={Eye} tone="white">Preview</ActionButton>
              <ExportMenu tone="sky" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
            </>
          }
        />

        <div className="mt-4 rounded-xl border border-sky-200/80 bg-sky-50/50 p-4 dark:border-sky-900/50 dark:bg-sky-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="text-xs font-black uppercase tracking-wider text-sky-800 dark:text-sky-300">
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
              <ActionButton onClick={exportDrafts} icon={FileDown} tone="sky" disabled={!drafts.length} size="sm">Export</ActionButton>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={draftsSearch}
                onChange={(event) => setDraftsSearch(event.target.value)}
                placeholder="Search saved inspections"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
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
                          <ActionButton onClick={() => loadDraft(draft)} tone="sky" size="sm">Edit</ActionButton>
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
            <ExportMenu tone="sky" onPdf={generatePdf} onExcel={generateExcel} onPrint={printPreview} />
          </div>
        }>
          <div ref={previewRef}>
            <Preview form={form} stockTotal={stockTotal} />
          </div>
        </Modal>
      )}

    </div>
    </InspectionTheme>
  );
}

function buildRows(form: InspectionForm, stockTotal: number): { items: string[][]; subTables: PdfSubTable[] } {
  const itemNo = (n: number) => String(form.includeMfmsDetails ? n : n - 5);

  const items: string[][] = [
    ['1', 'Date of inspection', formatDate(form.inspectionDate)],
    ['2', 'Name of the Dealer/Distributor', form.dealerName || '-'],
    ['3', 'License number', [form.licenceNo, form.licenceValidUpTo && `Valid up to: ${formatDate(form.licenceValidUpTo)}`].filter(Boolean).join(' - ') || '-'],
    ['3(a)', 'Sale point address', form.salePointAddress || '-'],
    ['3(b)', 'Storage point address', form.storagePointAddress || '-'],
    ['4', 'Whether the sale and stock premises are the same as those mentioned in the license', statusText(form.premisesSameAsLicence)],
    ...(form.includeMfmsDetails ? [
      ['5', 'mFMS ID number', form.mfmsId || '-'],
      ['6', 'e-Company name', form.eCompanyName || '-'],
      ['7', 'QR code number', form.qrCodeNo || '-'],
      ['8', 'Payment aggregator', form.paymentAggregator || '-'],
      ['9', 'Virtual payment address (VPA)', form.vpa || '-'],
    ] : []),
    [itemNo(10), 'Whether Certificate of Registration (License) displayed prominently or not', statusText(form.certificateDisplayed)],
    [itemNo(11), 'Whether the dealer has exhibited stock board and the price list', statusText(form.priceListExhibited)],
    [itemNo(12), 'Whether the license number is mentioned on sales invoices/cash memo', statusText(form.licenceNoOnInvoices)],
    [itemNo(13), 'Whether the dealer is selling fertilizer other than the fertilizers of Form "O" incorporated in CR', statusText(form.sellingOtherThanFormO)],
    [itemNo(14), 'Whether biofertilizers, if stocked/sold, are from authorized sources and conform to prescribed specifications and labeling requirements', statusText(form.biofertilizersAuthorized)],
    [itemNo(15), 'Whether dealer has obtained a certificate confirming the pages in Stock Register and Sale Bill Books', statusText(form.registerPagesCertificate)],
    [itemNo(16), 'Whether the Stock Register is updated or not', statusText(form.stockRegisterUpdated)],
    [itemNo(17), 'Whether the ground balance of stocks tallies with the stock register and ePOS, or whether there is any discrepancy', `${statusText(form.groundBalance)}${form.groundBalance.status === 'no' && form.discrepancyRows.length ? `\n${listOrNil(form.discrepancyRows, 'discrepancy/ies')}` : ''}`],
    [itemNo(18), 'Whether the dealer purchases stocks from approved and authorised sources. Verify the purchase invoices.', `${statusText(form.purchasesFromApprovedSources)}${form.purchaseInvoiceRows.length ? `\n${listOrNil(form.purchaseInvoiceRows, 'invoice(s)')}` : ''}`],
    [itemNo(19), 'Whether bills are being issued to consumers, duly mentioning the batch number and trade name of fertilizers', statusText(form.billsIssuedWithBatch)],
    [itemNo(20), 'Whether signature of purchaser is obtained on Sale Bills or not', statusText(form.purchaserSignatureOnBills)],
    [itemNo(21), 'Whether the Fertilizers are stored as per the provisions of FCO 1985', statusText(form.stocksStoredAsPerAct)],
    [itemNo(22), 'Whether the dealer / distributor / manufacturer is submitting reports regularly to the licensing officer', [statusText(form.reportsSubmitted), form.reportsSubmitted.status === 'no' && form.formDFailedSince ? `Failed to submit Form D since ${formatDate(form.formDFailedSince)}` : ''].filter(Boolean).join(' - ')],
    [itemNo(23), 'Any stock is detained for rectifiable violation', `${statusText(form.stockDetained)}${form.stockDetained.status === 'yes' && form.detentionRows.length ? `\n${listOrNil(form.detentionRows, 'stock(s) detained')}` : ''}`],
    [itemNo(24), 'Major offences committed, if any (give details of seizure of stocks)', `${statusText(form.majorOffences)}${form.majorOffences.status === 'yes' && form.seizureRows.length ? `\n${listOrNil(form.seizureRows, 'stock(s) seized')}` : ''}`],
    [itemNo(25), 'Details of fertilizer samples drawn', listOrNil(form.sampleRows, 'sample(s)')],
    [itemNo(26), 'Remarks', form.remarks.trim() || '-'],
  ];

  const subTables: PdfSubTable[] = [];
  if (form.groundBalance.status === 'no' && form.discrepancyRows.length) subTables.push({ title: `Item ${itemNo(17)} - Discrepancy details`, head: ['Fertilizer', 'Register Stock', 'ePOS Stock', 'Physical Stock', 'Variation', 'Remarks'], body: form.discrepancyRows.map((r) => { const e = parseFloat(r.eposBalance); const p = parseFloat(r.physicalBalance); return [r.product, r.registerBalance, r.eposBalance, r.physicalBalance, Number.isNaN(e) || Number.isNaN(p) ? '-' : String(e - p), r.remarks]; }) });
  if (form.purchaseInvoiceRows.length) subTables.push({ title: `Item ${itemNo(18)} - Purchase invoice verification`, head: ['Supplier name', 'Invoice number', 'Invoice date', 'Fertilizer product', 'Quantity', 'Remarks'], body: form.purchaseInvoiceRows.map((r) => [r.supplierName, r.invoiceNo, r.invoiceDate, r.product, r.quantity, r.remarks]) });
  if (form.stockDetained.status === 'yes' && form.detentionRows.length) subTables.push({ title: `Item ${itemNo(23)} - Detention details`, head: ['Fertilizer', 'Batch / Lot No.', 'Quantity', 'Reason for Detention', 'Detention Memo No. & Date'], body: form.detentionRows.map((r) => [r.fertilizer, r.batchLotNo, r.quantity, r.reasonDetention, r.detentionMemo]) });
  if (form.majorOffences.status === 'yes' && form.seizureRows.length) subTables.push({ title: `Item ${itemNo(24)} - Stock seized details`, head: ['Fertilizer', 'Batch / Lot No.', 'Quantity Seized', 'Reason / Violation', 'Seizure Memo No. & Date'], body: form.seizureRows.map((r) => [r.fertilizer, r.batchLotNo, r.quantitySeized, r.reasonViolation, r.seizureMemo]) });
  if (form.sampleRows.length) subTables.push({ title: `Item ${itemNo(25)} - Samples drawn`, head: ['Fertilizer', 'Sample code', 'Batch / Lot No.', 'Quantity', 'Name of Dealer/Manufacturer/Importer'], body: form.sampleRows.map((r) => [r.product, r.sampleDetails, r.batchNo, r.quantity, r.dealerImporter]) });
  subTables.push({ title: `Fertilizer stock position as on ${formatDate(form.inspectionDate)}`, head: ['S.No.', 'Product', `Current stock (${form.stockUnit || 'Bags'})`], body: [...form.stockRows.map((r, i) => [String(i + 1), r.product, r.currentStock]), ['', 'Total', String(stockTotal)]] });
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
  const stockTotal = form.stockRows.reduce((acc, r) => acc + (parseFloat(r.currentStock) || 0), 0);
  const { items, subTables } = buildRows(form, stockTotal);

  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(20, 83, 45);
  const fertTitle = 'Fertilizer Dealer Inspection Report';
  doc.text(fertTitle, pageWidth / 2, 16, { align: 'center' });
  const fertTitleWidth = doc.getTextWidth(fertTitle);
  doc.setDrawColor(20, 83, 45);
  doc.setLineWidth(0.4);
  doc.line(pageWidth / 2 - fertTitleWidth / 2, 18, pageWidth / 2 + fertTitleWidth / 2, 18);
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
      didParseCell: (data) => {
        if (data.section === 'body') {
          const rowData = table.body[data.row.index];
          const isTotal = rowData && rowData.some((c) => String(c ?? '').trim().toLowerCase() === 'total');
          if (isTotal) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.textColor = [20, 83, 45];
          }
        }
      },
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
  const dealerLabel = 'Signature of dealer and seal';
  const dealerWidth = doc.getTextWidth(dealerLabel);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.25);
  doc.line(margin, signatureY - 4.5, margin + dealerWidth, signatureY - 4.5);
  doc.text(dealerLabel, margin, signatureY);
  const dealerCenterX = margin + dealerWidth / 2;
  const signatureLabel = 'Signature of fertilizer inspector and seal';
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

function Preview({ form, stockTotal }: { form: InspectionForm; stockTotal: number }) {
  const { items, subTables } = buildRows(form, stockTotal);
  return (
    <div className="text-slate-900 dark:text-white" style={{ fontFamily: "'Times New Roman', Times, serif", lineHeight: 1.15 }}>
      <h3 className="mb-3 text-center text-base font-black">Fertilizer Dealer Inspection Report</h3>
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-sky-50 dark:bg-sky-950/40">
              <th className="w-12 border border-slate-400 px-2 py-1 text-left font-bold">No.</th>
              <th className="w-[42%] border border-slate-400 px-2 py-1 text-left font-bold">Particulars</th>
              <th className="border border-slate-400 px-2 py-1 text-left font-bold">Observation / Remarks</th>
            </tr>
          </thead>
          <tbody>
            {items.map(([no, label, value], i) => (
              <tr key={i}>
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
                {table.body.map((row, i) => {
                  const isTotal = row.some((c) => String(c ?? '').trim().toLowerCase() === 'total');
                  return (
                    <tr key={i} className={isTotal ? 'font-bold bg-slate-100/75 dark:bg-slate-800' : undefined}>
                      {row.map((cell, j) => (
                        <td
                          key={j}
                          className={`border border-slate-400 px-4 py-1 text-center ${isTotal ? 'font-bold' : ''}`}
                        >
                          {cell || (isTotal ? '' : '-')}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
      <div className="mt-8 flex justify-between text-xs font-bold signature-wrapper">
        <div className="signature-block signature-left">
          <p className="signature-label">Signature of dealer and seal</p>
          {form.dealerName.trim() && <p className="signature-name">({form.dealerName.trim()})</p>}
        </div>
        <div className="signature-block signature-right">
          <p className="signature-label">Signature of fertilizer inspector and seal</p>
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

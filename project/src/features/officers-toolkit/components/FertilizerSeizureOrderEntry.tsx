import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, Eye, FolderOpen, ListOrdered, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { ActionButton } from '../../../shared/components/ui/DesignSystem';
import { ExportActionsMenu } from './ExportActionsMenu';
import { currentFinancialYear } from '../../../shared/utils/financialYear';
import { withOthersOption, effectiveLocationValue } from '../../../shared/data/assistantDirectorLocation';
import { SuggestionInput } from '../inspection/SuggestionInput';
import { FERTILIZER_COMPANY_SUGGESTIONS, FERTILIZER_GRADE_SUGGESTIONS } from '../inspection/statutorySuggestions';
import {
  TELANGANA_DISTRICTS,
  getMandalsForDistrict,
} from '../../../shared/data/telanganaDistrictMandalData';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
import { patchEmptyOfficerFields, useOfficerJurisdictionAutofill } from '../hooks/useOfficerJurisdictionAutofill';
import {
  buildNoticeWordDocument,
  designationOptionsFor,
  formatNoticeDate,
  isAdaDesignation,
  isDaoDesignation,
  isMaoDesignation,
  NOTICE_FONT_STACK,
  noticeBlocksHtml,
  readStatutoryDetails,
  renderNoticePdfDocument,
  resolveDistrict,
  resolveMandal,
  SelectInput,
  TextInput,
  type NoticeBlock,
  type NoticeSegment,
} from './ShowCauseNoticeEntry';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { sha256Hex } from '../lib/fileHash';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { ChainedRecordPicker } from './ChainedRecordPicker';
import { consumeChainedInspectionHandoff, type ChainedPrefillData } from '../services/crossFormChainingService';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import type { Dealer } from '../../../shared/types/database';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { FIELD_ERROR_CLASSES, FieldErrorMessage } from './FieldError';
import { InspectionTheme, Modal } from '../inspection/ui';
interface FertSeizureProductRow {
  id: string;
  name: string;
  manufacturer: string;
  quantityMt: string;
  batchNo: string;
  remarks: string;
}

interface FertSeizureFormState {
  orderNumber: string;
  seizureDate: string;
  officerName: string;
  officerDesignation: string;
  mandal: string;
  manualMandal: string;
  district: string;
  manualDistrict: string;
  division: string;
  firmName: string;
  dealerAddress: string;
  fertilizerDesc: string;
  contravenedClause: string;
  premisesSameAsFirm: boolean;
  premises: string;
  witness1: string;
  witness2: string;
  products: FertSeizureProductRow[];
}

interface SavedFertSeizureOrder extends FertSeizureFormState {
  id: string;
  savedAt: string;
  issuedAt?: string;
  /** SHA-256 of the issued PDF, bound on download/print for later verification. */
  issuedPdfSha256?: string;
}

const STORAGE_KEY = 'agri-legal-fertilizer-seizure-orders';
const today = () => localTodayDate();
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const emptyProduct = (): FertSeizureProductRow => ({
  id: uid(),
  name: '',
  manufacturer: '',
  quantityMt: '',
  batchNo: '',
  remarks: '',
});

export function normalizeProducts(rows: (Partial<FertSeizureProductRow>)[] | undefined): FertSeizureProductRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [emptyProduct()];
  return rows.map((row) => ({
    ...emptyProduct(),
    ...row,
    id: row.id || uid(),
    name: row.name ?? '',
    manufacturer: row.manufacturer ?? '',
    quantityMt: row.quantityMt ?? '',
    batchNo: row.batchNo ?? '',
    remarks: row.remarks ?? '',
  }));
}

function readSavedOrders(): SavedFertSeizureOrder[] {
  try {
    const parsed = JSON.parse(safeStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.map((order) => ({
      ...order,
      products: normalizeProducts(order.products),
    }));
  } catch {
    return [];
  }
}

function writeSavedOrders(orders: SavedFertSeizureOrder[]) {
  safeStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
}

const FORM_DRAFT_KEY = `${STORAGE_KEY}-draft`;

function readFormDraft(): FertSeizureFormState | null {
  try {
    const raw = safeStorage.getItem(FORM_DRAFT_KEY);
    if (!raw) return null;
    const parsed = { ...makeInitialForm(), ...(JSON.parse(raw) as Partial<FertSeizureFormState>) };
    parsed.products = normalizeProducts(parsed.products);
    return parsed;
  } catch {
    return null;
  }
}

function makeInitialForm(): FertSeizureFormState {
  const fy = currentFinancialYear();
  const statutory = readStatutoryDetails('fertiliser');
  const resolvedDistrict = resolveDistrict(statutory.district || 'Kumurambheem Asifabad', statutory.manualDistrict || '');
  const resolvedMandal = resolveMandal(resolvedDistrict.district, statutory.mandal || 'Tiryani', statutory.manualMandal || '');
  return {
    orderNumber: `SZR/F/${fy}`,
    seizureDate: today(),
    officerName: statutory.officerName || '',
    officerDesignation: statutory.officerDesignation || 'Mandal Agriculture Officer & Fertilizer Inspector',
    mandal: resolvedMandal.mandal,
    manualMandal: resolvedMandal.manualMandal,
    district: resolvedDistrict.district,
    manualDistrict: resolvedDistrict.manualDistrict,
    division: statutory.division || '',
    firmName: statutory.dealerName || '',
    dealerAddress: statutory.dealerAddress || '',
    fertilizerDesc: '',
    contravenedClause: '',
    premisesSameAsFirm: true,
    premises: '',
    witness1: '',
    witness2: '',
    products: [emptyProduct()],
  };
}

// Seizure of fertilizer stock — Annexure 'AA' proforma notice issued to the
// dealer under clause 28(1)(d) of the Fertilizer (Control) Order, 1985.
export function buildSeizureModel(form: FertSeizureFormState): NoticeBlock[] {
  const officerDesignation = form.officerDesignation || 'Fertilizer Inspector';
  const mandalValue = effectiveLocationValue(form.mandal, form.manualMandal) || '________________';
  const districtValue = effectiveLocationValue(form.district, form.manualDistrict) || '________________';
  const districtDisplay = ['kumurambheem asifabad', 'kumrambheem asifabad'].includes(districtValue.toLowerCase()) ? 'Kumurambheem Asifabad' : districtValue;
  const divisionName = form.division.trim() || '________________';

  const firmDisplay = form.firmName.trim() || '____________________________';
  const dateValue = form.seizureDate ? formatNoticeDate(form.seizureDate) : '__________';
  const fertilizerDesc = form.fertilizerDesc.trim() || '________________';
  const clauseDisplay = form.contravenedClause.trim() || '________';
  const premisesDisplay = form.premisesSameAsFirm
    ? [
        form.dealerAddress.replace(/\s+/g, ' ').trim().replace(/,+$/, ''),
        `${mandalValue} Mandal`,
        `${districtDisplay} District`,
      ].filter(Boolean).join(', ')
    : form.premises.trim() || '____________________________';

  const designationParts = officerDesignation.split('&').map((part) => part.trim()).filter(Boolean);
  const signatureItems: NoticeSegment[][] = designationParts.length > 1
    ? [[{ text: `${designationParts[0]} &`, bold: true }], [{ text: designationParts.slice(1).join(' & ').replace(/,+$/, ''), bold: true }]]
    : [[{ text: officerDesignation, bold: true }]];

  const addressLines = form.dealerAddress.split('\n').map((line) => line.trim()).filter(Boolean);
  const dealerItems: NoticeSegment[][] = [
    [{ text: `M/s. ${firmDisplay},`, bold: true }],
    ...addressLines.map((line) => [{ text: `${line.replace(/,+$/, '')},`, bold: true }] as NoticeSegment[]),
    [{ text: `${mandalValue} Mandal,`, bold: true }],
    [{ text: `${districtDisplay} District.`, bold: true }],
  ];

  const productRows = form.products && form.products.length > 0 ? form.products : [emptyProduct()];
  const tableRows = productRows.map((item, index) => [
    String(index + 1),
    item.name || '',
    item.manufacturer || '',
    item.quantityMt || '',
    item.batchNo || '',
    item.remarks || '',
  ]);

  const witness1 = form.witness1.trim() || '____________________________';
  const witness2 = form.witness2.trim() || '____________________________';

  return [
    { kind: 'center', text: `ANNEXURE 'AA'`, bold: true, underline: true, size: 14 },
    { kind: 'center', text: '(Proforma of Notice to Dealer for Seizure of Fertiliser Stock — Clause 28(1)(d))', bold: true, size: 13 },
    { kind: 'gap', mm: 3 },
    {
      kind: 'memoRow',
      ...(form.orderNumber.trim() ? { left: [{ text: 'No: ' }, { text: form.orderNumber.trim(), bold: true }] } : {}),
      right: [{ text: 'Date: ' }, { text: dateValue, bold: true }],
    },
    { kind: 'gap', mm: 3 },
    { kind: 'center', text: 'NOTICE', bold: true, underline: true },
    { kind: 'gap', mm: 3 },
    {
      kind: 'para',
      firstLineIndent: 10,
      segments: [
        { text: 'Whereas I have reason to believe that the stock of fertilizer ' },
        { text: fertilizerDesc, bold: true },
        { text: ' in your possession, is being distributed, sold or used in contravention of the Clause ' },
        { text: clauseDisplay, bold: true },
        { text: ' of the Fertiliser (Control) Order, 1985.' },
      ],
    },
    { kind: 'gap', mm: 2 },
    {
      kind: 'para',
      segments: [
        { text: 'Under Clause 28(1)(d) of the Fertiliser (Control) Order, I hereby seize the following stock of fertilizer lying at the premises ' },
        { text: premisesDisplay, bold: true },
        { text: '.' },
      ],
    },
    { kind: 'gap', mm: 2 },
    {
      kind: 'gridTable',
      header: ['S.No.', 'Name of the fertilizer', 'Name of the manufacturer', 'Quantity', 'Batch No if applicable', 'Remarks'],
      colWeights: [8, 26, 24, 12, 15, 15],
      rows: tableRows,
      keepWithNext: true,
    },
    { kind: 'gap', mm: 3, keepWithNext: true },
    {
      kind: 'para',
      firstLineIndent: 10,
      keepWithNext: true,
      segments: [
        { text: 'You should not sell / dispose off or move the stock from the place where it is stored at present until further orders.' },
      ],
    },
    { kind: 'gap', mm: 8, keepWithNext: true },
    { kind: 'lines', items: signatureItems, align: 'right', centerLines: true, offsetX: 5, keepWithNext: true },
    { kind: 'gap', mm: 4, keepWithNext: true },
    { kind: 'lines', items: [[{ text: 'To', bold: true }]], keepWithNext: true },
    { kind: 'lines', items: dealerItems, indent: 8, keepWithNext: true },
    { kind: 'gap', mm: 4, keepWithNext: true },
    {
      kind: 'para',
      keepWithNext: true,
      segments: [
        { text: 'Witness: ', bold: true },
        { text: 'The above stock seizure notice is issued to the dealer in our presence.' },
      ],
    },
    { kind: 'lines', items: [[{ text: `1. ${witness1}` }], [{ text: `2. ${witness2}` }]], indent: 8, keepWithNext: true },
    { kind: 'gap', mm: 6, keepWithNext: true },
    { kind: 'lines', items: [[{ text: 'Signature of the Dealer in token of', bold: true }], [{ text: 'receipt of this notice', bold: true }]], align: 'right', centerLines: true, offsetX: 5, keepWithNext: true },
    { kind: 'gap', mm: 11.06 },
    { kind: 'lines', items: [[{ text: 'Copy to:', bold: true }]], keepWithNext: true },
    ...(isDaoDesignation(officerDesignation)
      ? `1. The Commissioner & Director of Agriculture, Telangana State, for favour of information and necessary action.\n2. The Asst. Director of Agriculture (R) concerned, for information and to serve the order on the dealer under proper dated acknowledgement.\n3. Stock File / Spare.`
      : isAdaDesignation(officerDesignation)
        ? `1. The District Agriculture Officer, ${districtDisplay}, for favour of information and necessary action.\n2. The Mandal Agriculture Officer concerned, for information and to serve the order on the dealer under proper dated acknowledgement.\n3. Stock File / Spare.`
        : `1. The Asst. Director of Agriculture (R), ${divisionName}, for information and necessary action.\n2. The District Agriculture Officer, ${districtDisplay}, for information and necessary action.\n3. Copy to Stock File.`
    ).split('\n').map((line): NoticeBlock => {
      const keepWithNext = false;
      const match = line.match(/^(\d+\.)\s*(.*)$/);
      return match
        ? { kind: 'labelPara', label: match[1], labelBold: false, segments: [{ text: match[2] }], keepWithNext, spaceAfter: 0 }
        : { kind: 'lines', items: [[{ text: line }]], keepWithNext };
    }),
  ];
}

export function FertilizerSeizureOrderEntry() {
  const [form, setForm] = useState<FertSeizureFormState>(() => readFormDraft() ?? makeInitialForm());
  const [savedOrders, setSavedOrders] = useState<SavedFertSeizureOrder[]>(() => readSavedOrders());
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [savedSearch, setSavedSearch] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<SavedFertSeizureOrder | null>(null);
  const [stepsGuideOpen, setStepsGuideOpen] = useState(true);
  const { toasts, removeToast, showSaved, showLoaded, showDeleted, showReset, showSuccess, showInfo, showWarning } = useToast();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useOfficerJurisdictionAutofill((defaults) => {
    setForm((prev) =>
      patchEmptyOfficerFields(prev as unknown as Record<string, unknown>, defaults, {
        officerName: 'officerName',
        designation: 'officerDesignation',
        district: 'district',
        division: 'division',
        mandal: 'mandal',
      }) as unknown as FertSeizureFormState
    );
  });

  const noticeBlocks = useMemo(() => buildSeizureModel(form), [form]);
  const previewHtml = useMemo(() => noticeBlocksHtml(noticeBlocks), [noticeBlocks]);

  const districtOptions = useMemo(
    () => withOthersOption(TELANGANA_DISTRICTS.map((item) => ({ label: item, value: item }))),
    []
  );
  const mandalOptions = useMemo(() => {
    if (form.district && form.district !== 'Others') {
      return withOthersOption(getMandalsForDistrict(form.district).map((item) => ({ label: item, value: item })));
    }
    return [{ label: 'Others', value: 'Others' }];
  }, [form.district]);
  const designationOptions = useMemo(() => {
    const base = designationOptionsFor('fertiliser');
    return form.officerDesignation && !base.some((item) => item.value === form.officerDesignation)
      ? [{ label: form.officerDesignation, value: form.officerDesignation }, ...base]
      : base;
  }, [form.officerDesignation]);

  const isADAOfficer = isAdaDesignation(form.officerDesignation);
  const isDAOOfficer = isDaoDesignation(form.officerDesignation);
  const isMAOOfficer = isMaoDesignation(form.officerDesignation);

  useEffect(() => {
    writeSavedOrders(savedOrders);
  }, [savedOrders]);

  useEffect(() => {
    try {
      safeStorage.setItem(FORM_DRAFT_KEY, JSON.stringify(form));
    } catch {}
  }, [form]);

  const updateForm = (patch: Partial<FertSeizureFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const { dealers: directoryDealers } = useDealers('fertilizer');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    updateForm({ firmName: dealer.dealer_name, dealerAddress: dealerAddressLine(dealer) });
  };

  const applyChainedPrefill = (prefill: ChainedPrefillData) => {
    const mappedProducts: FertSeizureProductRow[] = prefill.products.length > 0
      ? prefill.products.map((item) => ({
          id: uid(),
          name: item.grade || item.productName || '',
          manufacturer: item.manufacturer || item.producer || '',
          quantityMt: item.quantity || '',
          batchNo: item.batchOrLot || item.batchNumber || '',
          remarks: prefill.sampleCode
            ? `Sample ${prefill.sampleCode}`
            : prefill.orderNumber
              ? `Stop Sale ${prefill.orderNumber}`
              : '',
        }))
      : form.products;

    const firstProd = prefill.products[0];
    updateForm({
      firmName: prefill.firmName || form.firmName,
      dealerAddress: prefill.dealerAddress || form.dealerAddress,
      fertilizerDesc: firstProd?.grade || firstProd?.productName || form.fertilizerDesc,
      products: mappedProducts,
    });
  };

  useEffect(() => {
    const handoff = consumeChainedInspectionHandoff('seizure', 'fertilizer');
    if (handoff) {
      applyChainedPrefill(handoff.prefill);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateProduct = (id: string, patch: Partial<FertSeizureProductRow>) => {
    setForm((current) => ({
      ...current,
      products: current.products.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    }));
    if (patch.name !== undefined) {
      setFieldErrors((current) => {
        if (!current.productName) return current;
        const next = { ...current };
        delete next.productName;
        return next;
      });
    }
  };

  const addProduct = () => setForm((current) => ({ ...current, products: [...current.products, emptyProduct()] }));
  const removeProduct = (id: string) =>
    setForm((current) => ({ ...current, products: current.products.filter((row) => row.id !== id) }));

  const persistOrder = (notify = false, issue = false): SavedFertSeizureOrder => {
    const entryId = editingId || uid();
    const entry: SavedFertSeizureOrder = {
      ...form,
      id: entryId,
      savedAt: new Date().toISOString(),
      issuedAt: issue ? new Date().toISOString() : savedOrders.find((item) => item.id === entryId)?.issuedAt,
    };
    setSavedOrders((current) => [entry, ...current.filter((item) => item.id !== entry.id)]);
    setEditingId(entry.id);
    if (issue) void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'fertilizer', entry as unknown as Record<string, unknown>);
    if (notify) showSaved('Order saved', entry.orderNumber || 'Seizure of Stock Notice');
    return entry;
  };

  const saveOrder = () => persistOrder(true);

  // Persist the record when the document is actually issued (download/print),
  // not merely when the form is filled in.
  const persistOrderForExport = async (): Promise<SavedFertSeizureOrder | null> => {
    const errors: Record<string, string> = {};
    if (!String(form.firmName ?? '').trim()) errors.firmName = 'Firm name is required.';
    if (!form.products.some((row) => row.name.trim())) errors.productName = 'Enter the name of at least one fertilizer.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      showWarning('Please complete required fields', Object.values(errors)[0]);
      return null;
    }
    const dealer = String(form.firmName ?? '').trim();
    const f = form as unknown as Record<string, unknown>;
    const ref = String(f.orderNumber || f.noticeNumber || f.memoNumber || f.refNumber || '').trim();
    const ok = await askConfirm({
      title: `Issue Seizure of Stock Notice for ${dealer}${ref ? ` (${ref})` : ''}?`,
      message: 'The record will be saved to cloud records.',
      confirmLabel: 'Issue',
    });
    if (!ok) return null;
    return persistOrder(false, true);
  };

  // Binds the issued PDF's SHA-256 into the saved record + cloud payload so
  // the stored record can be verified against the document later.
  const bindIssuedPdfHash = (entry: SavedFertSeizureOrder, blob: Blob) => {
    void sha256Hex(blob)
      .then((hash) => {
        const bound: SavedFertSeizureOrder = { ...entry, issuedPdfSha256: hash };
        setSavedOrders((current) => current.map((item) => (item.id === entry.id ? bound : item)));
        void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'fertilizer', bound as unknown as Record<string, unknown>);
      })
      .catch(() => {});
  };

  const editSavedOrder = (order: SavedFertSeizureOrder) => {
    setForm({ ...order, products: normalizeProducts(order.products) });
    setEditingId(order.id);
    setShowPreview(false);
    showLoaded('Order loaded', order.orderNumber || 'Seizure of Stock Notice');
  };

  const deleteSavedOrder = (order: SavedFertSeizureOrder) => {
    setOrderToDelete(order);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteOrder = () => {
    if (orderToDelete) {
      setSavedOrders((current) => current.filter((item) => item.id !== orderToDelete.id));
      if (editingId === orderToDelete.id) setEditingId(null);
      const deleted = orderToDelete as unknown as Record<string, unknown>;
      const orderNumber = String(deleted.orderNumber || deleted.noticeNumber || deleted.memoNumber || deleted.refNumber || deleted.id || '');
      if (orderNumber) void OfficerCloudSyncService.deleteStatutoryOrderRecord('seizure', 'fertilizer', orderNumber);
      showDeleted('Order deleted', orderToDelete.orderNumber || 'Untitled order');
      setOrderToDelete(null);
    }
    setDeleteConfirmOpen(false);
  };

  const performReset = () => {
    setResetSpinKey((current) => current + 1);
    const next = makeInitialForm();
    setForm({
      ...next,
      orderNumber: '',
      seizureDate: '',
      officerName: '',
      officerDesignation: '',
      mandal: '',
      district: '',
      manualMandal: '',
      manualDistrict: '',
      division: '',
      firmName: '',
      dealerAddress: '',
      fertilizerDesc: '',
      contravenedClause: '',
      premises: '',
      witness1: '',
      witness2: '',
    });
    setEditingId(null);
    setShowPreview(false);
    showReset('Form reset');
  };

  const filteredSaved = useMemo(() => {
    const term = savedSearch.trim().toLowerCase();
    if (!term) return savedOrders;
    return savedOrders.filter((order) =>
      [order.orderNumber, order.firmName, order.seizureDate].join(' ').toLowerCase().includes(term)
    );
  }, [savedOrders, savedSearch]);

  const fileBase = () => `${form.orderNumber || 'seizure-of-stock-notice'}`.replace(/[\\/]/g, '-');

  const downloadPdf = async () => {
    const persisted = await persistOrderForExport();
    if (!persisted) return;
    const doc = await renderNoticePdfDocument(noticeBlocks, form.orderNumber || 'Seizure of Stock Notice', 'times');
    const pdfBlob = doc.output('blob');
    bindIssuedPdfHash(persisted, pdfBlob);
    const filename = `${fileBase()}.pdf`;
    doc.save(filename);
    showSuccess('PDF downloaded', filename, 8000, createOpenDownloadAction({ blob: pdfBlob, filename, mimeType: 'application/pdf' }));

    // Auto-archive in background (non-blocking)
    await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfBlob, {
      filename,
      documentCategory: 'order',
      documentNumber: form.orderNumber || undefined,
      documentDate: form.seizureDate,
      sourceModule: 'seizure',
      fileFormat: 'pdf',
      metadata: { ...form, commodity: 'fertilizer' },
    });
  };

  const printPreview = async () => {
    try {
      const persisted = await persistOrderForExport();
      if (!persisted) return;
      const doc = await renderNoticePdfDocument(noticeBlocks, form.orderNumber || 'Seizure of Stock Notice', 'times');
      const pdfBlob = doc.output('blob');
      bindIssuedPdfHash(persisted, pdfBlob);
      const pdfUrl = URL.createObjectURL(pdfBlob);
      const printWindow = window.open(pdfUrl, '_blank');
      if (printWindow) {
        printWindow.onload = () => {
          printWindow.print();
          URL.revokeObjectURL(pdfUrl);
        };
      } else {
        URL.revokeObjectURL(pdfUrl);
        showWarning('Print blocked', 'Please allow popups for this site to print the document.');
      }
    } catch (error) {
      console.error('Unable to generate PDF for printing:', error);
      showWarning('Print failed', 'Please try again.');
    }
  };

  const downloadWord = async () => {
    try {
      if (!(await persistOrderForExport())) return;
      const blob = await buildNoticeWordDocument(noticeBlocks, 'times');
      const url = URL.createObjectURL(blob);
      const filename = `${fileBase()}.docx`;
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      showSuccess('Word downloaded', filename, 8000, createOpenDownloadAction({ blob, filename, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));

      // Auto-archive in background (non-blocking)
      await OfficerDocumentArchiveService.archiveGeneratedDocument(blob, {
        filename,
        documentCategory: 'order',
        documentNumber: form.orderNumber || undefined,
        documentDate: form.seizureDate,
        sourceModule: 'seizure',
        fileFormat: 'docx',
        metadata: { ...form, commodity: 'fertilizer' },
      });
    } catch (error) {
      console.error('Unable to generate seizure notice Word document:', error);
      showWarning('Word export failed', 'Please try again.');
    }
  };

  const previewOrder = () => {
    setShowPreview(true);
    showInfo('Preview ready');
    window.requestAnimationFrame(() => previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };


  return (
    <div className="space-y-4 pb-10">
      <ToastContainer toasts={toasts} removeToast={removeToast} />
      {confirmDialog}
      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset form?"
        message="All entered details will be cleared."
        onConfirm={() => { setResetConfirmOpen(false); performReset(); }}
        onCancel={() => setResetConfirmOpen(false)}
      />
      <ConfirmDialog
        open={deleteConfirmOpen}
        title="Delete this order?"
        message={`Delete "${orderToDelete?.orderNumber || 'Untitled order'}"? This action cannot be undone.`}
        onConfirm={confirmDeleteOrder}
        onCancel={() => { setDeleteConfirmOpen(false); setOrderToDelete(null); }}
      />

      {stepsGuideOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          onClick={() => setStepsGuideOpen(false)}
        >
          <div
            className="relative w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-900/10 dark:bg-slate-900 dark:ring-white/10"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setStepsGuideOpen(false)}
              aria-label="Close seizure steps guide"
              className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-red-600 text-white shadow transition hover:bg-red-700"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src="/images/seizure-steps.webp"
              alt="Steps involved in the seizure of stock"
              loading="lazy"
              decoding="async"
              className="max-h-[82vh] w-full object-contain"
            />
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-start gap-2">
        <button type="button" onClick={() => setStepsGuideOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-white px-3 py-2 text-xs font-black text-sky-700 shadow-sm transition hover:bg-sky-50 dark:border-sky-800/50 dark:bg-slate-900 dark:text-sky-300 sm:text-sm">
          <ListOrdered className="h-4 w-4" aria-hidden="true" />
          Steps
        </button>
        <ActionButton size="sm" tone="primary" accent="sky" onClick={saveOrder} icon={Save}>Save Draft</ActionButton>
        <ActionButton tone="secondary" accent="sky" onClick={() => setShowSavedList(true)} icon={FolderOpen}>Drafts{savedOrders.length ? ` (${savedOrders.length})` : ''}</ActionButton>
        <ActionButton tone="secondary" className="text-red-600 dark:text-red-300" onClick={() => setResetConfirmOpen(true)}><RotateCcw key={resetSpinKey} className="h-3.5 w-3.5 reset-ccw-spin" aria-hidden="true" />Reset</ActionButton>
      </div>

      <div className="rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-sky-200/80 dark:border-sky-800/60 text-sm font-black uppercase tracking-wide text-sky-700 dark:text-sky-400 font-black">Officer Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <TextInput label="Fertilizer Inspector" value={form.officerName} onChange={(value) => updateForm({ officerName: value })} />
          <SelectInput label="Designation" value={form.officerDesignation} onChange={(value) => updateForm({ officerDesignation: value })} options={designationOptions} />
          <SelectInput
            label="District"
            value={form.district}
            onChange={(value) => updateForm({ district: value, mandal: '', manualMandal: '', manualDistrict: '' })}
            options={districtOptions}
          />
          {form.district === 'Others' && (
            <TextInput label="Enter District Name" value={form.manualDistrict} onChange={(value) => updateForm({ manualDistrict: value })} />
          )}
          {(isADAOfficer || isMAOOfficer) && (
            <DivisionPicker
              label="Division"
              district={form.district}
              value={form.division}
              onChange={(value) => updateForm({ division: value })}
            />
          )}
          <SelectInput
            label={isADAOfficer || isDAOOfficer ? 'Mandal (Place of seizure)' : 'Mandal'}
            value={form.mandal}
            onChange={(value) => updateForm({ mandal: value, manualMandal: value === 'Others' ? form.manualMandal : '' })}
            options={mandalOptions}
          />
          {form.mandal === 'Others' && (
            <TextInput label="Enter Mandal Name" value={form.manualMandal} onChange={(value) => updateForm({ manualMandal: value })} />
          )}
          <TextInput label="Notice No." optional value={form.orderNumber} onChange={(value) => updateForm({ orderNumber: value })} />
          <TextInput label="Date" type="date" value={form.seizureDate} onChange={(value) => updateForm({ seizureDate: value })} />
        </div>
      </div>

      <div className="rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-sky-200/80 dark:border-sky-800/60 text-sm font-black uppercase tracking-wide text-sky-700 dark:text-sky-400 font-black">Dealer Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <ChainedRecordPicker
            commodity="fertilizer"
            allowedSources={['sample', 'stop_sale', 'inspection']}
            onPick={applyChainedPrefill}
            label="Chain from Fertilizer Sample / Stop Sale / Inspection"
          />
          <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
          <TextInput label="Firm Name" value={form.firmName} onChange={(value) => updateForm({ firmName: value })} error={fieldErrors.firmName} />
          <label className="block md:col-span-3">
            <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Firm Address</span>
            <span className="mb-1 block text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
              {effectiveLocationValue(form.mandal, form.manualMandal) || 'Mandal'} Mandal,<br />
              {effectiveLocationValue(form.district, form.manualDistrict) || 'District'} District. (auto-added)
            </span>
            <textarea
              value={form.dealerAddress}
              onChange={(event) => updateForm({ dealerAddress: event.target.value })}
              placeholder="D.No, Road, Village"
              rows={2}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
            />
          </label>
        </div>
      </div>

      <div className="rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-sky-200/80 dark:border-sky-800/60 text-sm font-black uppercase tracking-wide text-sky-700 dark:text-sky-400 font-black">Seizure Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <TextInput label="Stock of Fertilizer (description)" value={form.fertilizerDesc} onChange={(value) => updateForm({ fertilizerDesc: value })} />
          <TextInput label="Contravened Clause" value={form.contravenedClause} onChange={(value) => updateForm({ contravenedClause: value })} />
          <div className="md:col-span-3">
            <label className="mb-1 flex items-center gap-2 text-xs font-black text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={form.premisesSameAsFirm}
                onChange={(event) => updateForm({ premisesSameAsFirm: event.target.checked, premises: '' })}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
              />
              Premises where stock lying — same as firm address
            </label>
            {form.premisesSameAsFirm ? (
              <p className="ml-6 text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
                Firm address + Mandal + District will be used in the notice
              </p>
            ) : (
              <div className="ml-6">
                <span className="mb-1 block text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
                  Enter D.No of Godown / Sale point with complete address
                </span>
                <textarea
                  value={form.premises}
                  onChange={(event) => updateForm({ premises: event.target.value })}
                  placeholder="D.No, Road, Village"
                  rows={2}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                />
              </div>
            )}
          </div>
          <TextInput label="Witness 1" value={form.witness1} onChange={(value) => updateForm({ witness1: value })} />
          <TextInput label="Witness 2" value={form.witness2} onChange={(value) => updateForm({ witness2: value })} />
        </div>
      </div>

      <div className="rounded-lg border border-sky-200/80 dark:border-sky-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="mb-3 pb-2 border-b border-sky-200/80 dark:border-sky-800/60 flex items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-wide text-sky-700 dark:text-sky-400 font-black">Seized Stock Details</h3>
          <ActionButton tone="primary" accent="sky" size="sm" onClick={addProduct} icon={Plus}>Add Row</ActionButton>
        </div>
        <div className="space-y-3">
          {form.products.map((row, index) => (
            <div key={row.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-black text-slate-500 dark:text-slate-400">Item {index + 1}</span>
                <ActionButton tone="tertiary" size="sm" onClick={() => removeProduct(row.id)} icon={Trash2} aria-label="Remove row" className="text-red-600 dark:text-red-300">Remove</ActionButton>
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <label className="block md:col-span-2">
                  <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Name of Fertilizer</span>
                  <SuggestionInput
                    value={row.name}
                    onChange={(value) => updateProduct(row.id, { name: value })}
                    suggestions={FERTILIZER_GRADE_SUGGESTIONS}
                    placeholder="Type fertilizer grade..."
                    className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100${index === 0 && fieldErrors.productName ? ` ${FIELD_ERROR_CLASSES}` : ''}`}
                  />
                  {index === 0 && <FieldErrorMessage message={fieldErrors.productName} />}
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Name of the Manufacturer</span>
                  <SuggestionInput
                    value={row.manufacturer}
                    onChange={(value) => updateProduct(row.id, { manufacturer: value })}
                    suggestions={FERTILIZER_COMPANY_SUGGESTIONS}
                    placeholder="Type manufacturer..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
                <TextInput label="Quantity" value={row.quantityMt} onChange={(value) => updateProduct(row.id, { quantityMt: value })} />
                <TextInput label="Batch No (if applicable)" value={row.batchNo} onChange={(value) => updateProduct(row.id, { batchNo: value })} />
                <TextInput label="Remarks" value={row.remarks} onChange={(value) => updateProduct(row.id, { remarks: value })} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <ActionButton size="sm" tone="secondary" accent="sky" onClick={previewOrder} icon={Eye}>Preview</ActionButton>
        <ExportActionsMenu accent="sky" onPdf={downloadPdf} onWord={downloadWord} onPrint={printPreview} />
      </div>

      {showPreview && (
        <section ref={previewRef} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-black text-slate-900 dark:text-white">Seizure of Stock Notice Preview</h3>
            <ActionButton tone="secondary" size="sm" onClick={() => setShowPreview(false)} icon={X} aria-label="Close preview" className="!text-red-600 dark:!text-red-400">Close</ActionButton>
          </div>
          <div
            className="max-h-[520px] overflow-auto rounded-lg bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-white shadow-inner ring-1 ring-slate-100"
            style={{ fontFamily: NOTICE_FONT_STACK, fontSize: '12pt', lineHeight: 1.15 }}
            dangerouslySetInnerHTML={{ __html: previewHtml }}
          />
        </section>
      )}

      {showSavedList && (
        <InspectionTheme tone="sky">
          <Modal title="Saved orders" wide onClose={() => setShowSavedList(false)}>
            <div className="relative mb-3 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={savedSearch}
                onChange={(event) => setSavedSearch(event.target.value)}
                placeholder="Search saved orders"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-sky-500 focus:ring-4 focus:ring-sky-100"
              />
              {savedSearch && <SearchClearButton onClick={() => setSavedSearch('')} />}
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Notice No.</th>
                    <th className="px-3 py-2">Firm</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Items</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSaved.map((order) => (
                    <tr key={order.id}>
                      <td className="px-3 py-2 font-black">{order.orderNumber}</td>
                      <td className="px-3 py-2">{order.firmName || '-'}</td>
                      <td className="px-3 py-2">{formatNoticeDate(order.seizureDate) || '-'}</td>
                      <td className="px-3 py-2">{order.products?.length || '-'}</td>
                      <td className="px-3 py-2">
                        {order.issuedAt ? (
                          <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-black text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">Issued</span>
                        ) : (
                          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-black text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">Draft</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <ActionButton tone="tertiary" size="sm" onClick={() => { setShowSavedList(false); editSavedOrder(order); }} icon={Edit3}>Edit</ActionButton>
                          <ActionButton tone="danger" size="sm" onClick={() => deleteSavedOrder(order)} aria-label="Delete saved order" className="px-2"><Trash2 className="h-3.5 w-3.5" aria-hidden="true" /></ActionButton>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredSaved.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center font-semibold text-slate-500 dark:text-slate-400">{savedOrders.length ? 'No matching orders.' : 'No saved orders yet.'}</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Modal>
        </InspectionTheme>
      )}
    </div>
  );
}

import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, Eye, FolderOpen, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { ActionButton } from '../../../shared/components/ui/DesignSystem';
import { ExportActionsMenu } from './ExportActionsMenu';
import { currentFinancialYear } from '../../../shared/utils/financialYear';
import { withOthersOption, effectiveLocationValue } from '../../../shared/data/assistantDirectorLocation';
import { SuggestionInput } from '../inspection/SuggestionInput';
import { PESTICIDE_MANUFACTURER_SUGGESTIONS, PESTICIDE_TECHNICAL_SUGGESTIONS } from '../inspection/statutorySuggestions';
import {
  TELANGANA_DISTRICTS,
  getMandalsForDistrict,
} from '../../../shared/data/telanganaDistrictMandalData';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import { createOpenDownloadAction } from '../../documents/lib/documentActions';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { useConfirmDialog } from '../../../shared/components/ui/useConfirmDialog';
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
} from './ShowCauseNoticeEntry';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { sha256Hex } from '../lib/fileHash';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { FIELD_ERROR_CLASSES, FieldErrorMessage } from './FieldError';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { ChainedRecordPicker } from './ChainedRecordPicker';
import { consumeChainedInspectionHandoff, type ChainedPrefillData } from '../services/crossFormChainingService';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import type { Dealer } from '../../../shared/types/database';
import { InspectionTheme, Modal } from '../inspection/ui';
interface PestSeizureProductRow {
  id: string;
  name: string;
  manufacturedBy: string;
  batchNo: string;
  mfgDate: string;
  expiryDate: string;
  quantity: string;
  folioNo: string;
  remarks: string;
}

interface PestSeizureFormState {
  refNumber: string;
  seizureDate: string;
  officerName: string;
  officerDesignation: string;
  mandal: string;
  manualMandal: string;
  district: string;
  manualDistrict: string;
  division: string;
  firmName: string;
  premisesAt: string;
  folioNo: string;
  products: PestSeizureProductRow[];
}

interface SavedPestSeizureOrder extends PestSeizureFormState {
  id: string;
  savedAt: string;
  issuedAt?: string;
  /** SHA-256 of the issued PDF, bound on download/print for later verification. */
  issuedPdfSha256?: string;
}

const STORAGE_KEY = 'agri-legal-pesticide-seizure-orders';
const today = () => localTodayDate();
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const emptyProduct = (): PestSeizureProductRow => ({
  id: uid(),
  name: '',
  manufacturedBy: '',
  batchNo: '',
  mfgDate: '',
  expiryDate: '',
  quantity: '',
  folioNo: '',
  remarks: '',
});

export function normalizeProducts(rows: (Partial<PestSeizureProductRow>)[] | undefined): PestSeizureProductRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [emptyProduct()];
  return rows.map((row) => ({
    ...emptyProduct(),
    ...row,
    id: row.id || uid(),
    name: row.name ?? '',
    manufacturedBy: row.manufacturedBy ?? '',
    batchNo: row.batchNo ?? '',
    mfgDate: row.mfgDate ?? '',
    expiryDate: row.expiryDate ?? '',
    quantity: row.quantity ?? '',
    folioNo: row.folioNo ?? '',
    remarks: row.remarks ?? '',
  }));
}

function readSavedOrders(): SavedPestSeizureOrder[] {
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

function writeSavedOrders(orders: SavedPestSeizureOrder[]) {
  safeStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
}

const FORM_DRAFT_KEY = `${STORAGE_KEY}-draft`;

function readFormDraft(): PestSeizureFormState | null {
  try {
    const raw = safeStorage.getItem(FORM_DRAFT_KEY);
    if (!raw) return null;
    const parsed = { ...makeInitialForm(), ...(JSON.parse(raw) as Partial<PestSeizureFormState>) };
    parsed.products = normalizeProducts(parsed.products);
    return parsed;
  } catch {
    return null;
  }
}

function makeInitialForm(): PestSeizureFormState {
  const fy = currentFinancialYear();
  const statutory = readStatutoryDetails('pesticide');
  const resolvedDistrict = resolveDistrict(statutory.district || 'Kumurambheem Asifabad', statutory.manualDistrict || '');
  const resolvedMandal = resolveMandal(resolvedDistrict.district, statutory.mandal || 'Tiryani', statutory.manualMandal || '');
  return {
    refNumber: `REC/P/${fy}`,
    seizureDate: today(),
    officerName: statutory.officerName || '',
    officerDesignation: statutory.officerDesignation || 'Mandal Agriculture Officer & Insecticide Inspector',
    mandal: resolvedMandal.mandal,
    manualMandal: resolvedMandal.manualMandal,
    district: resolvedDistrict.district,
    manualDistrict: resolvedDistrict.manualDistrict,
    division: statutory.division || '',
    firmName: statutory.dealerName || '',
    premisesAt: '',
    folioNo: '',
    products: [emptyProduct()],
  };
}

// Form V(B) — Form of Receipt for the Seized Insecticides [See rule 32],
// seizure under clause (d) of sub-section (1) of section 21 of the
// Insecticides Act, 1968.
export function buildSeizureModel(form: PestSeizureFormState): NoticeBlock[] {
  const officerDesignation = form.officerDesignation || 'Insecticide Inspector';
  const mandalValue = effectiveLocationValue(form.mandal, form.manualMandal) || '________________';
  const districtValue = effectiveLocationValue(form.district, form.manualDistrict) || '________________';
  const districtDisplay = ['kumurambheem asifabad', 'kumrambheem asifabad'].includes(districtValue.toLowerCase()) ? 'Kumurambheem Asifabad' : districtValue;
  const firmDisplay = form.firmName.trim() || '____________________________';
  const premisesInline = form.premisesAt.replace(/\s+/g, ' ').trim().replace(/,+$/, '');
  const premisesDisplay = `${premisesInline ? `${premisesInline}, ` : ''}${mandalValue} Mandal, ${districtDisplay} District`;
  const rowFolios = form.products.map((p) => p.folioNo?.trim()).filter(Boolean);
  const folioDisplay = (rowFolios.length > 0 ? Array.from(new Set(rowFolios)).join(', ') : form.folioNo?.trim()) || '__________';
  const divisionName = form.division.trim() || '________________';
  const dateValue = form.seizureDate ? formatNoticeDate(form.seizureDate) : '__________';

  const parsed = form.seizureDate ? new Date(`${form.seizureDate}T00:00:00`) : null;
  const dayDisplay = parsed ? String(parsed.getDate()).padStart(2, '0') : '____';
  const monthDisplay = parsed ? parsed.toLocaleString('en-US', { month: 'long' }) : '________';
  const yearDisplay = parsed ? String(parsed.getFullYear()).slice(2) : '____';

  const addressLines = form.premisesAt.split('\n').map((line) => line.trim()).filter(Boolean);
  const dealerItems: { text: string; bold?: boolean }[][] = [
    [{ text: `M/s. ${firmDisplay},`, bold: true }],
    ...addressLines.map((line) => [{ text: `${line.replace(/,+$/, '')},`, bold: true }] as { text: string; bold?: boolean }[]),
    [{ text: `${mandalValue} Mandal,`, bold: true }],
    [{ text: `${districtDisplay} District.`, bold: true }],
  ];

  const designationParts = officerDesignation.split('&').map((part) => part.trim()).filter(Boolean);
  const signatureItems: { text: string; bold?: boolean }[][] = designationParts.length > 1
    ? [[{ text: `${designationParts[0]} &`, bold: true }], [{ text: designationParts.slice(1).join(' & ').replace(/,+$/, ''), bold: true }]]
    : [[{ text: officerDesignation, bold: true }]];
  const issuedByPlace = isDaoDesignation(officerDesignation)
    ? districtDisplay
    : isAdaDesignation(officerDesignation)
      ? divisionName
      : mandalValue;
  const issuedByDisplay = `${officerDesignation}, ${issuedByPlace}`;

  const productRows = form.products && form.products.length > 0 ? form.products : [emptyProduct()];
  const tableRows = productRows.map((item, index) => {
    const mfgText = item.mfgDate ? (formatNoticeDate(item.mfgDate) || item.mfgDate) : '';
    const expText = item.expiryDate ? (formatNoticeDate(item.expiryDate) || item.expiryDate) : '';
    const dates = [
      mfgText ? `Mfg: ${mfgText}` : '',
      expText ? `Exp: ${expText}` : '',
    ].filter(Boolean).join(' / ') || [item.mfgDate, item.expiryDate].filter(Boolean).join(' / ');

    const remarksParts = [
      item.folioNo?.trim() ? `Page/Folio: ${item.folioNo.trim()}` : '',
      item.remarks?.trim() ? item.remarks.trim() : '',
    ].filter(Boolean);
    const remarksDisplay = remarksParts.join('; ');

    return [
      String(index + 1),
      item.name || '',
      item.manufacturedBy || '',
      item.batchNo || '',
      dates,
      item.quantity || '',
      remarksDisplay,
    ];
  });

  return [
    { kind: 'center', text: 'V (B): FORM OF RECEIPT FOR THE SEIZED INSECTICIDES', bold: true, underline: true, size: 13 },
    { kind: 'center', text: '[See rule 32]', bold: true },
    { kind: 'gap', mm: 4 },
    ...(form.refNumber.trim()
      ? [
          { kind: 'memoRow', left: [{ text: 'No: ' }, { text: form.refNumber.trim(), bold: true }], right: [{ text: 'Date: ' }, { text: dateValue, bold: true }] } as NoticeBlock,
          { kind: 'gap', mm: 2 } as NoticeBlock,
        ]
      : []),
    { kind: 'lines', items: [[{ text: 'To,', bold: true }]] },
    { kind: 'lines', items: dealerItems, indent: 8 },
    { kind: 'gap', mm: 3 },
    {
      kind: 'para',
      firstLineIndent: 10,
      segments: [
        { text: 'The stock of the insecticide(s) detailed below has this day ' },
        { text: dayDisplay, bold: true },
        { text: ' of the month ' },
        { text: monthDisplay, bold: true },
        { text: ' of year 20' },
        { text: yearDisplay, bold: true },
        { text: ' been seized by me, ' },
        { text: issuedByDisplay, bold: true },
        { text: ' under the provisions of clause (d) of sub-section (1) of section 21 of the ' },
        { text: 'Insecticides Act, 1968', bold: true },
        { text: ', from the premises of ' },
        { text: `M/s ${firmDisplay}`, bold: true },
        { text: ' situated at ' },
        { text: premisesDisplay, bold: true },
        { text: ' :' },
      ],
    },
    { kind: 'gap', mm: 2 },
    {
      kind: 'gridTable',
      header: [
        'S.No',
        'Name of the insecticide with complete details, like purity, type of formulation, etc.',
        'Manufactured by',
        'Batch Number',
        'Date of manufacture and date of expiry',
        'Stock quantity as on date (indicate units also)',
        'Remarks (Mention page/folio number of the stock register)',
      ],
      colWeights: [7, 21, 16, 11, 15, 15, 15],
      rows: tableRows,
    },
    { kind: 'gap', mm: 3 },
    {
      kind: 'para',
      firstLineIndent: 10,
      keepWithNext: true,
      segments: [
        { text: 'I have appended my signatures with date and seal on the page/folio number ' },
        { text: folioDisplay, bold: true },
        { text: ' of the stock register of insecticides and taken a copy thereof for record.' },
      ],
    },
    { kind: 'gap', mm: 10, keepWithNext: true },
    {
      kind: 'memoRow',
      leftLines: [
        [{ text: 'Place: ' }, { text: mandalValue, bold: true }],
        [{ text: 'Date: ' }, { text: dateValue, bold: true }],
      ],
      rightLines: signatureItems,
      keepWithNext: true,
    },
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

export function PesticideSeizureOrderEntry() {
  const [form, setForm] = useState<PestSeizureFormState>(() => readFormDraft() ?? makeInitialForm());
  const [savedOrders, setSavedOrders] = useState<SavedPestSeizureOrder[]>(() => readSavedOrders());
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [savedSearch, setSavedSearch] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<SavedPestSeizureOrder | null>(null);
  const { toasts, removeToast, showSaved, showLoaded, showDeleted, showReset, showSuccess, showInfo, showWarning } = useToast();
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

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
    const base = designationOptionsFor('pesticide');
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

  const updateForm = (patch: Partial<PestSeizureFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const { dealers: directoryDealers } = useDealers('pesticide');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    updateForm({ firmName: dealer.dealer_name, premisesAt: dealerAddressLine(dealer) });
  };

  const applyChainedPrefill = (prefill: ChainedPrefillData) => {
    const mappedProducts: PestSeizureProductRow[] = prefill.products.length > 0
      ? prefill.products.map((item) => ({
          id: uid(),
          name: item.tradeName && item.technicalName && item.tradeName !== item.technicalName
            ? `${item.tradeName} (${item.technicalName})`
            : item.tradeName || item.technicalName || item.productName || '',
          manufacturedBy: item.manufacturer || item.producer || '',
          batchNo: item.batchOrLot || item.batchNumber || '',
          mfgDate: item.mfgDate || '',
          expiryDate: item.expiryDate || '',
          quantity: item.quantity || '',
          folioNo: '',
          remarks: prefill.sampleCode
            ? `Sample ${prefill.sampleCode}`
            : prefill.orderNumber
              ? `Stop Sale ${prefill.orderNumber}`
              : '',
        }))
      : form.products;

    updateForm({
      firmName: prefill.firmName || form.firmName,
      premisesAt: prefill.dealerAddress || form.premisesAt,
      products: mappedProducts,
    });
  };

  useEffect(() => {
    const handoff = consumeChainedInspectionHandoff('seizure', 'pesticide');
    if (handoff) {
      applyChainedPrefill(handoff.prefill);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateProduct = (id: string, patch: Partial<PestSeizureProductRow>) => {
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

  const persistOrder = (notify = false, issue = false): SavedPestSeizureOrder => {
    const entryId = editingId || uid();
    const entry: SavedPestSeizureOrder = {
      ...form,
      id: entryId,
      savedAt: new Date().toISOString(),
      issuedAt: issue ? new Date().toISOString() : savedOrders.find((item) => item.id === entryId)?.issuedAt,
    };
    setSavedOrders((current) => [entry, ...current.filter((item) => item.id !== entry.id)]);
    setEditingId(entry.id);
    if (issue) void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'pesticide', entry as unknown as Record<string, unknown>);
    if (notify) showSaved('Order saved', entry.refNumber || 'Receipt for Seized Insecticides');
    return entry;
  };

  const saveOrder = () => persistOrder(true);

  // Persist the record when the document is actually issued (download/print),
  // not merely when the form is filled in.
  const persistOrderForExport = async (): Promise<SavedPestSeizureOrder | null> => {
    const errors: Record<string, string> = {};
    if (!String(form.firmName ?? '').trim()) errors.firmName = 'Firm name is required.';
    if (!form.products.some((row) => row.name.trim())) errors.productName = 'Enter the name of at least one insecticide.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      showWarning('Please complete required fields', Object.values(errors)[0]);
      return null;
    }
    const dealer = String(form.firmName ?? '').trim();
    const f = form as unknown as Record<string, unknown>;
    const ref = String(f.orderNumber || f.noticeNumber || f.memoNumber || f.refNumber || '').trim();
    const ok = await askConfirm({
      title: `Issue Receipt for Seized Insecticides for ${dealer}${ref ? ` (${ref})` : ''}?`,
      message: 'The record will be saved to cloud records.',
      confirmLabel: 'Issue',
    });
    if (!ok) return null;
    return persistOrder(false, true);
  };

  // Binds the issued PDF's SHA-256 into the saved record + cloud payload so
  // the stored record can be verified against the document later.
  const bindIssuedPdfHash = (entry: SavedPestSeizureOrder, blob: Blob) => {
    void sha256Hex(blob)
      .then((hash) => {
        const bound: SavedPestSeizureOrder = { ...entry, issuedPdfSha256: hash };
        setSavedOrders((current) => current.map((item) => (item.id === entry.id ? bound : item)));
        void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'pesticide', bound as unknown as Record<string, unknown>);
      })
      .catch(() => {});
  };

  const editSavedOrder = (order: SavedPestSeizureOrder) => {
    setForm({ ...order, products: normalizeProducts(order.products) });
    setEditingId(order.id);
    setShowPreview(false);
    showLoaded('Order loaded', order.refNumber || 'Receipt for Seized Insecticides');
  };

  const deleteSavedOrder = (order: SavedPestSeizureOrder) => {
    setOrderToDelete(order);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteOrder = () => {
    if (orderToDelete) {
      setSavedOrders((current) => current.filter((item) => item.id !== orderToDelete.id));
      if (editingId === orderToDelete.id) setEditingId(null);
      const deleted = orderToDelete as unknown as Record<string, unknown>;
      const orderNumber = String(deleted.orderNumber || deleted.noticeNumber || deleted.memoNumber || deleted.refNumber || deleted.id || '');
      if (orderNumber) void OfficerCloudSyncService.deleteStatutoryOrderRecord('seizure', 'pesticide', orderNumber);
      showDeleted('Order deleted', orderToDelete.refNumber || 'Untitled order');
      setOrderToDelete(null);
    }
    setDeleteConfirmOpen(false);
  };

  const performReset = () => {
    setResetSpinKey((current) => current + 1);
    const next = makeInitialForm();
    setForm({
      ...next,
      refNumber: '',
      seizureDate: '',
      officerName: '',
      officerDesignation: '',
      mandal: '',
      district: '',
      manualMandal: '',
      manualDistrict: '',
      division: '',
      firmName: '',
      premisesAt: '',
      folioNo: '',
      products: [emptyProduct()],
    });
    setEditingId(null);
    setShowPreview(false);
    showReset('Form reset');
  };

  const filteredSaved = useMemo(() => {
    const term = savedSearch.trim().toLowerCase();
    if (!term) return savedOrders;
    return savedOrders.filter((order) =>
      [order.refNumber, order.firmName, order.seizureDate].join(' ').toLowerCase().includes(term)
    );
  }, [savedOrders, savedSearch]);

  const fileBase = () => `${form.refNumber || 'receipt-seized-insecticides'}`.replace(/[\\/]/g, '-');

  const downloadPdf = async () => {
    const persisted = await persistOrderForExport();
    if (!persisted) return;
    const doc = await renderNoticePdfDocument(noticeBlocks, form.refNumber || 'Receipt for Seized Insecticides', 'times');
    const pdfBlob = doc.output('blob');
    bindIssuedPdfHash(persisted, pdfBlob);
    const filename = `${fileBase()}.pdf`;
    doc.save(filename);
    showSuccess('PDF downloaded', filename, 8000, createOpenDownloadAction({ blob: pdfBlob, filename, mimeType: 'application/pdf' }));

    // Auto-archive in background (non-blocking)
    await OfficerDocumentArchiveService.archiveGeneratedDocument(pdfBlob, {
      filename,
      documentCategory: 'order',
      documentNumber: form.refNumber || undefined,
      documentDate: form.seizureDate,
      sourceModule: 'seizure',
      fileFormat: 'pdf',
      metadata: { ...form, commodity: 'pesticide' },
    });
  };

  const printPreview = async () => {
    try {
      const persisted = await persistOrderForExport();
      if (!persisted) return;
      const doc = await renderNoticePdfDocument(noticeBlocks, form.refNumber || 'Receipt for Seized Insecticides', 'times');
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
        documentNumber: form.refNumber || undefined,
        documentDate: form.seizureDate,
        sourceModule: 'seizure',
        fileFormat: 'docx',
        metadata: { ...form, commodity: 'pesticide' },
      });
    } catch (error) {
      console.error('Unable to generate seizure receipt Word document:', error);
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
        message={`Delete "${orderToDelete?.refNumber || 'Untitled order'}"? This action cannot be undone.`}
        onConfirm={confirmDeleteOrder}
        onCancel={() => { setDeleteConfirmOpen(false); setOrderToDelete(null); }}
      />

      <div className="flex flex-wrap items-center justify-start gap-2">
        <ActionButton size="sm" tone="primary" accent="amber" onClick={saveOrder} icon={Save}>Save Draft</ActionButton>
        <ActionButton tone="secondary" accent="amber" onClick={() => setShowSavedList(true)} icon={FolderOpen}>Drafts{savedOrders.length ? ` (${savedOrders.length})` : ''}</ActionButton>
        <ActionButton tone="secondary" className="text-red-600 dark:text-red-300" onClick={() => setResetConfirmOpen(true)}><RotateCcw key={resetSpinKey} className="h-3.5 w-3.5 reset-ccw-spin" aria-hidden="true" />Reset</ActionButton>
      </div>

      <div className="rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-amber-200/80 dark:border-amber-800/60 text-sm font-black uppercase tracking-wide text-amber-700 dark:text-amber-400 font-black">Officer Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <TextInput label="Insecticide Inspector" value={form.officerName} onChange={(value) => updateForm({ officerName: value })} />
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
          <TextInput label="Order No." optional value={form.refNumber} onChange={(value) => updateForm({ refNumber: value })} />
          <TextInput label="Date" type="date" value={form.seizureDate} onChange={(value) => updateForm({ seizureDate: value })} />
        </div>
      </div>

      <div className="rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-amber-200/80 dark:border-amber-800/60 text-sm font-black uppercase tracking-wide text-amber-700 dark:text-amber-400 font-black">Dealer Details</h3>
        <div className="grid gap-3">
          <ChainedRecordPicker
            commodity="pesticide"
            allowedSources={['sample', 'stop_sale', 'inspection']}
            onPick={applyChainedPrefill}
            label="Chain from Pesticide Sample / Stop Sale / Inspection"
          />
          <DealerPartySelect dealers={directoryDealers} onPick={applyDealerPick} label="Select dealer / party" />
          <TextInput label="Firm Name" value={form.firmName} onChange={(value) => updateForm({ firmName: value })} error={fieldErrors.firmName} />
          <label className="block">
            <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Firm Address</span>
            <span className="mb-1 block text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
              {effectiveLocationValue(form.mandal, form.manualMandal) || 'Mandal'} Mandal,<br />
              {effectiveLocationValue(form.district, form.manualDistrict) || 'District'} District. (auto-added)
            </span>
            <textarea
              value={form.premisesAt}
              onChange={(event) => updateForm({ premisesAt: event.target.value })}
              placeholder="D.No, Road, Village"
              rows={2}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
            />
          </label>
        </div>
      </div>

      <div className="rounded-lg border border-amber-200/80 dark:border-amber-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="mb-3 pb-2 border-b border-amber-200/80 dark:border-amber-800/60 flex items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-wide text-amber-700 dark:text-amber-400 font-black">Seized Stock Details</h3>
          <ActionButton tone="primary" accent="amber" size="sm" onClick={addProduct} icon={Plus}>Add Row</ActionButton>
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
                  <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Name of the Insecticide (purity, formulation etc.)</span>
                  <SuggestionInput
                    value={row.name}
                    onChange={(value) => updateProduct(row.id, { name: value })}
                    suggestions={PESTICIDE_TECHNICAL_SUGGESTIONS}
                    placeholder="Type technical / formulation..."
                    className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100${index === 0 && fieldErrors.productName ? ` ${FIELD_ERROR_CLASSES}` : ''}`}
                  />
                  {index === 0 && <FieldErrorMessage message={fieldErrors.productName} />}
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Manufactured by</span>
                  <SuggestionInput
                    value={row.manufacturedBy}
                    onChange={(value) => updateProduct(row.id, { manufacturedBy: value })}
                    suggestions={PESTICIDE_MANUFACTURER_SUGGESTIONS}
                    placeholder="Type manufacturer..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
                <TextInput label="Batch Number" value={row.batchNo} onChange={(value) => updateProduct(row.id, { batchNo: value })} />
                <TextInput label="Date of Manufacture" type="date" value={row.mfgDate} onChange={(value) => updateProduct(row.id, { mfgDate: value })} />
                <TextInput label="Date of Expiry" type="date" value={row.expiryDate} onChange={(value) => updateProduct(row.id, { expiryDate: value })} />
                <TextInput label="Stock Quantity (with units)" value={row.quantity} onChange={(value) => updateProduct(row.id, { quantity: value })} />
                <TextInput label="Page / Folio No. of Stock Register" value={row.folioNo} onChange={(value) => updateProduct(row.id, { folioNo: value })} />
                <div className="md:col-span-4">
                  <TextInput label="Remarks" value={row.remarks} onChange={(value) => updateProduct(row.id, { remarks: value })} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <ActionButton size="sm" tone="secondary" accent="amber" onClick={previewOrder} icon={Eye}>Preview</ActionButton>
        <ExportActionsMenu accent="amber" onPdf={downloadPdf} onWord={downloadWord} onPrint={printPreview} />
      </div>

      {showPreview && (
        <section ref={previewRef} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-black text-slate-900 dark:text-white">Form V(B) — Receipt for Seized Insecticides Preview</h3>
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
        <InspectionTheme tone="amber">
          <Modal title="Saved orders" wide onClose={() => setShowSavedList(false)}>
            <div className="relative mb-3 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={savedSearch}
                onChange={(event) => setSavedSearch(event.target.value)}
                placeholder="Search saved orders"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-amber-500 focus:ring-4 focus:ring-amber-100"
              />
              {savedSearch && <SearchClearButton onClick={() => setSavedSearch('')} />}
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-100 dark:border-slate-800">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs font-black uppercase text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Order No.</th>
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
                      <td className="px-3 py-2 font-black">{order.refNumber}</td>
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

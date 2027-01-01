import { localTodayDate } from '../../../shared/utils/dateUtils';
import { SearchClearButton } from '../../../shared/components/ui/SearchClearButton';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, Eye, FolderOpen, Plus, RotateCcw, Save, Search, Trash2, X } from 'lucide-react';
import { ActionButton } from '../../../shared/components/ui/DesignSystem';
import { ExportActionsMenu } from './ExportActionsMenu';
import { currentFinancialYear } from '../../../shared/utils/financialYear';
import { withOthersOption, effectiveLocationValue } from '../../../shared/data/assistantDirectorLocation';
import { SuggestionInput } from '../inspection/SuggestionInput';
import { getSeedVarietiesForCrop, OLMS_SEED_COMPANIES } from '../inspection/statutorySuggestions';
import { FIELD_ERROR_CLASSES, FieldErrorMessage } from './FieldError';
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
import { CROP_OPTIONS } from '../pages/SeedDealerInspection';

import { safeStorage } from '../../../shared/lib/safeStorage';
import { sha256Hex } from '../lib/fileHash';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { useDealers, dealerAddressLine } from '../../../shared/hooks/useDealers';
import { DealerPartySelect } from '../../../shared/components/DealerPartySelect';
import { ChainedRecordPicker } from './ChainedRecordPicker';
import { consumeChainedInspectionHandoff, type ChainedPrefillData } from '../services/crossFormChainingService';
import { DivisionPicker } from '../../../shared/components/ui/DivisionPicker';
import { InspectionTheme, Modal } from '../inspection/ui';
import type { Dealer } from '../../../shared/types/database';
interface SeedSeizureProductRow {
  id: string;
  crop: string;
  cropOther: string;
  variety: string;
  lotNo: string;
  source: string;
  quantity: string;
  remarks: string;
}

interface SeedSeizureFormState {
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
  dealerAddress: string;
  recordsDetails: string;
  products: SeedSeizureProductRow[];
}

interface SavedSeedSeizureOrder extends SeedSeizureFormState {
  id: string;
  savedAt: string;
  issuedAt?: string;
  /** SHA-256 of the issued PDF, bound on download/print for later verification. */
  issuedPdfSha256?: string;
}

const STORAGE_KEY = 'agri-legal-seed-seizure-orders';
const today = () => localTodayDate();
const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const emptyProduct = (): SeedSeizureProductRow => ({
  id: uid(),
  crop: '',
  cropOther: '',
  variety: '',
  lotNo: '',
  source: '',
  quantity: '',
  remarks: '',
});

function readSavedOrders(): SavedSeedSeizureOrder[] {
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

function writeSavedOrders(orders: SavedSeedSeizureOrder[]) {
  safeStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
}

const FORM_DRAFT_KEY = `${STORAGE_KEY}-draft`;

export function normalizeProducts(rows: (Partial<SeedSeizureProductRow> & { name?: string; company?: string; batchNo?: string })[] | undefined): SeedSeizureProductRow[] {
  if (!Array.isArray(rows) || rows.length === 0) return [emptyProduct()];
  return rows.map((row) => ({
    ...emptyProduct(),
    ...row,
    id: row.id || uid(),
    crop: row.crop ?? '',
    cropOther: row.cropOther ?? '',
    variety: row.variety ?? row.name ?? '',
    source: row.source ?? row.company ?? '',
    lotNo: row.lotNo ?? row.batchNo ?? '',
    quantity: row.quantity ?? '',
    remarks: row.remarks ?? '',
  }));
}

function readFormDraft(): SeedSeizureFormState | null {
  try {
    const raw = safeStorage.getItem(FORM_DRAFT_KEY);
    if (!raw) return null;
    const parsed = { ...makeInitialForm(), ...(JSON.parse(raw) as Partial<SeedSeizureFormState>) };
    parsed.products = normalizeProducts(parsed.products);
    return parsed;
  } catch {
    return null;
  }
}

function makeInitialForm(): SeedSeizureFormState {
  const fy = currentFinancialYear();
  const statutory = readStatutoryDetails('seed');
  const resolvedDistrict = resolveDistrict(statutory.district || 'Kumurambheem Asifabad', statutory.manualDistrict || '');
  const resolvedMandal = resolveMandal(resolvedDistrict.district, statutory.mandal || 'Tiryani', statutory.manualMandal || '');
  return {
    refNumber: `REC/S/${fy}`,
    seizureDate: today(),
    officerName: statutory.officerName || '',
    officerDesignation: statutory.officerDesignation || 'Mandal Agriculture Officer & Seed Inspector',
    mandal: resolvedMandal.mandal,
    manualMandal: resolvedMandal.manualMandal,
    district: resolvedDistrict.district,
    manualDistrict: resolvedDistrict.manualDistrict,
    division: statutory.division || '',
    firmName: statutory.dealerName || '',
    dealerAddress: statutory.dealerAddress || '',
    recordsDetails: '',
    products: [emptyProduct()],
  };
}

// Form IV — Form of Receipt of Records seized under Clause (4) of
// Sub-section (1) of Section 14 of the Seeds Act, 1966 (No. 54 of 1966).
export function buildSeizureModel(form: SeedSeizureFormState): NoticeBlock[] {
  const mandalValue = effectiveLocationValue(form.mandal, form.manualMandal) || '________________';
  const districtValue = effectiveLocationValue(form.district, form.manualDistrict) || '________________';
  const districtDisplay = ['kumurambheem asifabad', 'kumrambheem asifabad'].includes(districtValue.toLowerCase()) ? 'Kumurambheem Asifabad' : districtValue;
  const divisionName = form.division.trim() || '________________';
  const officerDesignation = form.officerDesignation || 'Seed Inspector';
  const firmDisplay = form.firmName.trim() || '____________________________';
  const premisesDisplay = [
    form.dealerAddress.replace(/\s+/g, ' ').trim().replace(/,+$/, ''),
    `${mandalValue} Mandal`,
    `${districtDisplay} District`,
  ].filter(Boolean).join(', ') || '____________________________';
  const dateValue = form.seizureDate ? formatNoticeDate(form.seizureDate) : '__________';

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

  const addressLines = form.dealerAddress.split('\n').map((line) => line.trim()).filter(Boolean);
  const dealerItems = [
    [{ text: `M/s. ${firmDisplay},`, bold: true }],
    ...addressLines.map((line) => [{ text: `${line.replace(/,+$/, '')},`, bold: true }]),
    [{ text: `${mandalValue} Mandal,`, bold: true }],
    [{ text: `${districtDisplay} District.`, bold: true }],
  ];

  const recordLines = form.recordsDetails
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const recordItems = recordLines.length
    ? recordLines.map((line, index) => [{ text: `${index + 1}. ${line}` }])
    : [[{ text: '1. ...................................................................................' }],
       [{ text: '2. ...................................................................................' }],
       [{ text: '3. ...................................................................................' }]];

  const productRows = form.products && form.products.length > 0 ? form.products : [emptyProduct()];
  const tableRows = productRows.map((item, index) => {
    const crop = item.crop === 'Others' ? (item.cropOther || '').trim() : (item.crop || '').trim();
    const variety = (item.variety || '').trim();
    const seedName = [crop, variety].filter(Boolean).join(' / ') || (crop || variety || '');
    return [
      String(index + 1),
      seedName,
      item.lotNo || '',
      item.source || '',
      item.quantity || '',
      item.remarks || '',
    ];
  });

  return [
    { kind: 'center', text: 'FORM IV', bold: true, underline: true, size: 14 },
    { kind: 'center', text: '(Form of Receipt of Records)', bold: true, size: 14 },
    { kind: 'gap', mm: 4 },
    ...(form.refNumber.trim()
      ? [
          { kind: 'memoRow', left: [{ text: 'No: ' }, { text: form.refNumber.trim(), bold: true }], right: [{ text: 'Date: ' }, { text: dateValue, bold: true }] } as NoticeBlock,
          { kind: 'gap', mm: 2 } as NoticeBlock,
        ]
      : []),
    { kind: 'lines', items: [[{ text: 'To,', bold: true }]] },
    { kind: 'lines', items: dealerItems, indent: 8 },
    { kind: 'gap', mm: 4 },
    {
      kind: 'para',
      firstLineIndent: 10,
      segments: [
        { text: 'The records detailed below have this day been Seized by me, ' },
        { text: issuedByDisplay, bold: true },
        { text: ' under the provisions of Clause (4) of Sub section (1) of section 14 of the ' },
        { text: 'Seeds Act, 1966', bold: true },
        { text: ' (No. 54 of 1966) from the premises of ' },
        { text: `M/s. ${firmDisplay}`, bold: true },
        { text: ' situated at ' },
        { text: premisesDisplay, bold: true },
        { text: '.' },
      ],
    },
    { kind: 'gap', mm: 5 },
    { kind: 'lines', items: [[{ text: 'Details of seed stock seized', bold: true, underline: true }]], keepWithNext: true },
    { kind: 'gap', mm: 1, keepWithNext: true },
    {
      kind: 'gridTable',
      header: ['S.No.', 'Name of Seed (Crop & Variety)', 'Lot / Batch No.', 'Source / Purchased from', 'Quantity', 'Remarks'],
      colWeights: [7, 28, 14, 22, 12, 17],
      rows: tableRows,
    },
    { kind: 'gap', mm: 4 },
    { kind: 'lines', items: [[{ text: 'Details of records Seized', bold: true, underline: true }]] },
    { kind: 'gap', mm: 2 },
    { kind: 'lines', items: recordItems },
    { kind: 'gap', mm: 8 },
    {
      kind: 'memoRow',
      leftLines: [
        [{ text: 'Place : ' }, { text: mandalValue, bold: true }],
        [{ text: 'Date : ' }, { text: dateValue, bold: true }],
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

export function SeedSeizureOrderEntry() {
  const [form, setForm] = useState<SeedSeizureFormState>(() => readFormDraft() ?? makeInitialForm());
  const [savedOrders, setSavedOrders] = useState<SavedSeedSeizureOrder[]>(() => readSavedOrders());
  const { askConfirm, confirmDialog } = useConfirmDialog();
  const [savedSearch, setSavedSearch] = useState('');
  const [showSavedList, setShowSavedList] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const [resetSpinKey, setResetSpinKey] = useState(0);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<SavedSeedSeizureOrder | null>(null);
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
    const base = designationOptionsFor('seed');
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

  const updateForm = (patch: Partial<SeedSeizureFormState>) => {
    setForm((current) => ({ ...current, ...patch }));
    setFieldErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key];
      return next;
    });
  };
  const { dealers: directoryDealers } = useDealers('seed');
  const applyDealerPick = (dealer: Dealer | null) => {
    if (!dealer) return;
    updateForm({ firmName: dealer.dealer_name, dealerAddress: dealerAddressLine(dealer) });
  };

  const applyChainedPrefill = (prefill: ChainedPrefillData) => {
    const mappedProducts: SeedSeizureProductRow[] = prefill.products.length > 0
      ? prefill.products.map((item) => {
          const rawCrop = (item.crop || '').trim();
          const matchedCrop = CROP_OPTIONS.find((c) => c.toLowerCase() === rawCrop.toLowerCase());
          return {
            id: uid(),
            crop: matchedCrop || (rawCrop ? 'Other' : ''),
            cropOther: matchedCrop ? '' : rawCrop,
            variety: item.variety || '',
            lotNo: item.lotNumber || item.batchOrLot || '',
            source: item.producer || item.manufacturer || '',
            quantity: item.quantity || '',
            remarks: prefill.sampleCode
              ? `Sample ${prefill.sampleCode}`
              : prefill.orderNumber
                ? `Stop Sale ${prefill.orderNumber}`
                : '',
          };
        })
      : form.products;

    updateForm({
      firmName: prefill.firmName || form.firmName,
      dealerAddress: prefill.dealerAddress || form.dealerAddress,
      products: mappedProducts,
    });
  };

  useEffect(() => {
    const handoff = consumeChainedInspectionHandoff('seizure', 'seed');
    if (handoff) {
      applyChainedPrefill(handoff.prefill);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateProduct = (id: string, patch: Partial<SeedSeizureProductRow>) => {
    setForm((current) => ({
      ...current,
      products: current.products.map((row) => (row.id === id ? { ...row, ...patch } : row)),
    }));
    if (patch.variety !== undefined || patch.crop !== undefined) {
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

  const persistOrder = (notify = false, issue = false): SavedSeedSeizureOrder => {
    const entryId = editingId || uid();
    const entry: SavedSeedSeizureOrder = {
      ...form,
      id: entryId,
      savedAt: new Date().toISOString(),
      issuedAt: issue ? new Date().toISOString() : savedOrders.find((item) => item.id === entryId)?.issuedAt,
    };
    setSavedOrders((current) => [entry, ...current.filter((item) => item.id !== entry.id)]);
    setEditingId(entry.id);
    if (issue) void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'seed', entry as unknown as Record<string, unknown>);
    if (notify) showSaved('Order saved', entry.refNumber || 'Receipt of Records');
    return entry;
  };

  const saveOrder = () => persistOrder(true);

  // Persist the record when the document is actually issued (download/print),
  // not merely when the form is filled in.
  const persistOrderForExport = async (): Promise<SavedSeedSeizureOrder | null> => {
    const errors: Record<string, string> = {};
    if (!String(form.firmName ?? '').trim()) errors.firmName = 'Firm name is required.';
    if (!form.products.some((row) => row.variety.trim())) errors.productName = 'Enter the variety of at least one seed lot.';
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      showWarning('Please complete required fields', Object.values(errors)[0]);
      return null;
    }
    const dealer = String(form.firmName ?? '').trim();
    const f = form as unknown as Record<string, unknown>;
    const ref = String(f.orderNumber || f.noticeNumber || f.memoNumber || f.refNumber || '').trim();
    const ok = await askConfirm({
      title: `Issue Receipt of Records for ${dealer}${ref ? ` (${ref})` : ''}?`,
      message: 'The record will be saved to cloud records.',
      confirmLabel: 'Issue',
    });
    if (!ok) return null;
    return persistOrder(false, true);
  };

  // Binds the issued PDF's SHA-256 into the saved record + cloud payload so
  // the stored record can be verified against the document later.
  const bindIssuedPdfHash = (entry: SavedSeedSeizureOrder, blob: Blob) => {
    void sha256Hex(blob)
      .then((hash) => {
        const bound: SavedSeedSeizureOrder = { ...entry, issuedPdfSha256: hash };
        setSavedOrders((current) => current.map((item) => (item.id === entry.id ? bound : item)));
        void OfficerCloudSyncService.syncStatutoryOrder('seizure', 'seed', bound as unknown as Record<string, unknown>);
      })
      .catch(() => {});
  };

  const editSavedOrder = (order: SavedSeedSeizureOrder) => {
    setForm({ ...order, products: normalizeProducts(order.products) });
    setEditingId(order.id);
    setShowPreview(false);
    showLoaded('Order loaded', order.refNumber || 'Receipt of Records');
  };

  const deleteSavedOrder = (order: SavedSeedSeizureOrder) => {
    setOrderToDelete(order);
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteOrder = () => {
    if (orderToDelete) {
      setSavedOrders((current) => current.filter((item) => item.id !== orderToDelete.id));
      if (editingId === orderToDelete.id) setEditingId(null);
      const deleted = orderToDelete as unknown as Record<string, unknown>;
      const orderNumber = String(deleted.orderNumber || deleted.noticeNumber || deleted.memoNumber || deleted.refNumber || deleted.id || '');
      if (orderNumber) void OfficerCloudSyncService.deleteStatutoryOrderRecord('seizure', 'seed', orderNumber);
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
      dealerAddress: '',
      recordsDetails: '',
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

  const fileBase = () => `${form.refNumber || 'receipt-of-records'}`.replace(/[\\/]/g, '-');

  const downloadPdf = async () => {
    const persisted = await persistOrderForExport();
    if (!persisted) return;
    const doc = await renderNoticePdfDocument(noticeBlocks, form.refNumber || 'Receipt of Records', 'times');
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
      metadata: { ...form, commodity: 'seed' },
    });
  };

  const printPreview = async () => {
    try {
      const persisted = await persistOrderForExport();
      if (!persisted) return;
      const doc = await renderNoticePdfDocument(noticeBlocks, form.refNumber || 'Receipt of Records', 'times');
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
        metadata: { ...form, commodity: 'seed' },
      });
    } catch (error) {
      console.error('Unable to generate record receipt Word document:', error);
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
        <ActionButton size="sm" tone="primary" accent="emerald" onClick={saveOrder} icon={Save}>Save Draft</ActionButton>
        <ActionButton tone="secondary" accent="emerald" onClick={() => setShowSavedList(true)} icon={FolderOpen}>Drafts{savedOrders.length ? ` (${savedOrders.length})` : ''}</ActionButton>
        <ActionButton tone="secondary" className="text-red-600 dark:text-red-300" onClick={() => setResetConfirmOpen(true)}><RotateCcw key={resetSpinKey} className="h-3.5 w-3.5 reset-ccw-spin" aria-hidden="true" />Reset</ActionButton>
      </div>

      <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-emerald-200/80 dark:border-emerald-800/60 text-sm font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-400 font-black">Officer Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <TextInput label="Seed Inspector" value={form.officerName} onChange={(value) => updateForm({ officerName: value })} />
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
            <TextInput label="Enter Mandal / Area Name" value={form.manualMandal} onChange={(value) => updateForm({ manualMandal: value })} />
          )}
          <TextInput label="Notice No." optional value={form.refNumber} onChange={(value) => updateForm({ refNumber: value })} />
          <TextInput label="Date" type="date" value={form.seizureDate} onChange={(value) => updateForm({ seizureDate: value })} />
        </div>
      </div>

      <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-emerald-200/80 dark:border-emerald-800/60 text-sm font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-400 font-black">Dealer Details</h3>
        <div className="grid gap-3 md:grid-cols-3">
          <ChainedRecordPicker
            commodity="seed"
            allowedSources={['sample', 'stop_sale', 'inspection']}
            onPick={applyChainedPrefill}
            label="Chain from Seed Sample / Stop Sale / Inspection"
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

      <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <h3 className="mb-2.5 pb-2 border-b border-emerald-200/80 dark:border-emerald-800/60 text-sm font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-400 font-black">Details of Records Seized</h3>
        <label className="block">
          <span className="mb-1 block text-[10px] font-semibold leading-tight text-slate-400 dark:text-slate-500">
            One record per line — e.g., stock register, sale bills, purchase invoices
          </span>
          <textarea
            value={form.recordsDetails}
            onChange={(event) => updateForm({ recordsDetails: event.target.value })}
            placeholder={'Stock register\nSale bills\nPurchase invoices'}
            rows={4}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
          />
        </label>
      </div>

      <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <div className="mb-3 pb-2 border-b border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-between gap-3">
          <h3 className="text-sm font-black uppercase tracking-wide text-emerald-700 dark:text-emerald-400 font-black">Seized Stock Details</h3>
          <ActionButton tone="primary" accent="emerald" size="sm" onClick={addProduct} icon={Plus}>Add Row</ActionButton>
        </div>
        <div className="space-y-3">
          {form.products.map((row, index) => (
            <div key={row.id} className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-black text-slate-500 dark:text-slate-400">Item {index + 1}</span>
                <ActionButton tone="tertiary" size="sm" onClick={() => removeProduct(row.id)} icon={Trash2} aria-label="Remove row" className="text-red-600 dark:text-red-300">Remove</ActionButton>
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <SelectInput
                  label="Crop"
                  value={row.crop}
                  onChange={(value) => updateProduct(row.id, { crop: value, cropOther: value === 'Others' ? row.cropOther : '' })}
                  options={withOthersOption(CROP_OPTIONS.map((item) => ({ label: item, value: item })))}
                />
                {row.crop === 'Others' ? (
                  <TextInput label="Enter Crop" value={row.cropOther} onChange={(value) => updateProduct(row.id, { cropOther: value })} />
                ) : (
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Variety</span>
                    <SuggestionInput
                      value={row.variety}
                      onChange={(value) => updateProduct(row.id, { variety: value })}
                      suggestions={getSeedVarietiesForCrop(row.crop)}
                      placeholder="Type variety..."
                      className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100${index === 0 && fieldErrors.productName ? ` ${FIELD_ERROR_CLASSES}` : ''}`}
                    />
                    {index === 0 && <FieldErrorMessage message={fieldErrors.productName} />}
                  </label>
                )}
                {row.crop === 'Others' && (
                  <label className="block">
                    <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Variety</span>
                    <SuggestionInput
                      value={row.variety}
                      onChange={(value) => updateProduct(row.id, { variety: value })}
                      suggestions={getSeedVarietiesForCrop(row.cropOther)}
                      placeholder="Type variety..."
                      className={`w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100${index === 0 && fieldErrors.productName ? ` ${FIELD_ERROR_CLASSES}` : ''}`}
                    />
                    {index === 0 && <FieldErrorMessage message={fieldErrors.productName} />}
                  </label>
                )}
                <TextInput label="Lot / Batch No." value={row.lotNo} onChange={(value) => updateProduct(row.id, { lotNo: value })} />
                <label className="block">
                  <span className="mb-1 block text-xs font-black text-slate-600 dark:text-slate-300">Source / Purchased from</span>
                  <SuggestionInput
                    value={row.source}
                    onChange={(value) => updateProduct(row.id, { source: value })}
                    suggestions={OLMS_SEED_COMPANIES}
                    placeholder="Type seed company..."
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
                  />
                </label>
                <TextInput label="Quantity" value={row.quantity} onChange={(value) => updateProduct(row.id, { quantity: value })} />
                <TextInput label="Remarks" value={row.remarks} onChange={(value) => updateProduct(row.id, { remarks: value })} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <ActionButton size="sm" tone="secondary" accent="emerald" onClick={previewOrder} icon={Eye}>Preview</ActionButton>
        <ExportActionsMenu accent="emerald" onPdf={downloadPdf} onWord={downloadWord} onPrint={printPreview} />
      </div>

      {showPreview && (
        <section ref={previewRef} className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h3 className="text-base font-black text-slate-900 dark:text-white">Form IV — Receipt of Records Preview</h3>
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
        <InspectionTheme tone="emerald">
          <Modal title="Saved orders" wide onClose={() => setShowSavedList(false)}>
            <div className="relative mb-3 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
              <input
                value={savedSearch}
                onChange={(event) => setSavedSearch(event.target.value)}
                placeholder="Search saved orders"
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 py-2 pl-9 pr-8 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-100"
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

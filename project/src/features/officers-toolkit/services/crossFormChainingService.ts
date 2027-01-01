import type { StatutoryCommodity } from '../../auth/types/officerAuth';
import {
  EnforcementTrackerService,
  type EnforcementData,
  type InspectionRow,
  type OrderRow,
  type SampleRow,
} from './enforcementTrackerService';

export type ChainedSourceKind = 'sample' | 'stop_sale' | 'inspection';

export interface ChainedProductItem {
  id: string;
  productName?: string;
  crop?: string;
  variety?: string;
  lotNumber?: string;
  batchNumber?: string;
  batchOrLot?: string;
  grade?: string;
  tradeName?: string;
  technicalName?: string;
  manufacturer?: string;
  producer?: string;
  mfgDate?: string;
  expiryDate?: string;
  quantity?: string;
  unit?: string;
  estimatedValue?: string;
  invoiceNo?: string;
}

export interface ChainedPrefillData {
  sourceKind: ChainedSourceKind;
  sourceId: string;
  sourceLabel: string;
  commodity: StatutoryCommodity;
  firmName: string;
  dealerName: string;
  dealerAddress: string;
  licenceNumber: string;
  orderNumber?: string;
  orderDate?: string;
  sampleCode?: string;
  sampleDate?: string;
  labStatus?: string;
  labReportRef?: string;
  failureFinding?: string;
  inspectionDate?: string;
  observations?: string;
  products: ChainedProductItem[];
}

export type ChainedTargetAction = 'stop_sale' | 'show_cause' | 'seizure';

export interface ChainedHandoffPayload {
  targetAction: ChainedTargetAction;
  commodity: StatutoryCommodity;
  prefill: ChainedPrefillData;
}

const HANDOFF_STORAGE_KEY = 'agronix_chained_enforcement_handoff_v1';

let cachedData: EnforcementData | null = null;
let cachedAt = 0;
let inflightPromise: Promise<EnforcementData> | null = null;
const CACHE_TTL_MS = 30_000;

export async function fetchChainingData(forceRefresh = false): Promise<EnforcementData> {
  const now = Date.now();
  if (!forceRefresh && cachedData && now - cachedAt < CACHE_TTL_MS) {
    return cachedData;
  }
  if (!forceRefresh && inflightPromise) {
    return inflightPromise;
  }
  inflightPromise = EnforcementTrackerService.fetchAll()
    .then((data) => {
      cachedData = data;
      cachedAt = Date.now();
      return data;
    })
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

const str = (value: unknown): string => String(value ?? '').trim();

function buildAddressFromJson(json: Record<string, unknown>): string {
  return (
    str(json.dealerAddress) ||
    str(json.firmAddress) ||
    str(json.premisesAddress) ||
    str(json.premisesAt) ||
    str(json.address) ||
    str(json.dealerPlace) ||
    ''
  );
}

export function extractSamplePrefill(sample: SampleRow): ChainedPrefillData {
  const json = (sample.covering_letter_json ?? {}) as Record<string, unknown>;
  const firmName = str(sample.firm_name) || str(json.firmName) || str(json.dealerName);
  const dealerName = str(json.dealerName) || firmName;
  const dealerAddress = buildAddressFromJson(json);
  const licenceNumber =
    str(json.licenceNumber) ||
    str(json.licenseNumber) ||
    str(json.formA2Number) ||
    str(json.licenseNo) ||
    '';

  const batchOrLot =
    str(sample.batch_no) ||
    str(json.batchNo) ||
    str(json.batchNumber) ||
    str(json.lotNo) ||
    str(json.lotNumber);

  const product: ChainedProductItem = {
    id: `sample-${sample.id}`,
    crop: str(json.seedName) || str(json.crop),
    variety: str(json.variety),
    grade: str(json.fertilizerName) || str(json.nameGrade) || str(json.productName),
    tradeName: str(json.tradeName) || str(json.productName) || str(json.insecticideName),
    technicalName: str(json.technicalName) || str(json.activeIngredient),
    productName:
      sample.commodity === 'fertilizer'
        ? str(json.fertilizerName) || str(json.nameGrade) || str(json.productName)
        : sample.commodity === 'pesticide'
          ? str(json.tradeName) || str(json.technicalName) || str(json.productName)
          : [str(json.seedName) || str(json.crop), str(json.variety)].filter(Boolean).join(' - '),
    lotNumber: batchOrLot,
    batchNumber: batchOrLot,
    batchOrLot,
    manufacturer: str(json.manufacturerName) || str(json.manufacturer) || str(json.supplierName),
    producer: str(json.seedCompany) || str(json.producerName) || str(json.sourceOfSupply) || str(json.manufacturer),
    mfgDate: str(json.mfgDate) || str(json.manufacturingDate) || str(json.dateOfTesting),
    expiryDate: str(json.expiryDate) || str(json.validUpto),
    quantity: str(json.stockQuantity) || str(json.quantity) || str(json.sampleQuantity),
    unit: str(json.unit) || str(json.stockUnit),
    invoiceNo: str(json.invoiceNo) || str(json.billNo),
  };

  const failureFinding = str(json.failureFinding);
  const labReportRef = str(sample.lab_report_ref) || str(json.labReportRef);
  const obsParts = [
    sample.sample_code ? `Sample Code: ${sample.sample_code}` : '',
    sample.date_of_sampling ? `drawn on ${sample.date_of_sampling}` : '',
    sample.lab_status === 'TEST_FAILED' && failureFinding ? `Lab Result: ${failureFinding}` : '',
    labReportRef ? `Lab Report Ref: ${labReportRef}` : '',
  ].filter(Boolean);

  return {
    sourceKind: 'sample',
    sourceId: sample.id,
    sourceLabel: `Sample ${sample.sample_code || sample.date_of_sampling}`,
    commodity: sample.commodity,
    firmName,
    dealerName,
    dealerAddress,
    licenceNumber,
    sampleCode: sample.sample_code,
    sampleDate: sample.date_of_sampling,
    labStatus: sample.lab_status,
    labReportRef,
    failureFinding,
    observations: obsParts.join(' | '),
    products: [product],
  };
}

export function extractOrderPrefill(order: OrderRow): ChainedPrefillData {
  const payload = (order.payload_json ?? {}) as Record<string, unknown>;
  const firmName = str(order.firm_name) || str(payload.firmName);
  const dealerName = str(payload.dealerName) || firmName;
  const dealerAddress = buildAddressFromJson(payload);
  const licenceNumber =
    str(payload.licenceNumber) ||
    str(payload.licenseNumber) ||
    str(payload.formA2Number) ||
    str(payload.licenseNo) ||
    '';

  const rawProducts = Array.isArray(payload.products) ? (payload.products as Record<string, unknown>[]) : [];
  const products: ChainedProductItem[] = rawProducts.map((row, idx) => ({
    id: str(row.id) || `ord-${order.id}-${idx}`,
    productName: str(row.productName) || str(row.nameGrade) || str(row.tradeName) || str(row.crop),
    crop: str(row.crop),
    variety: str(row.variety),
    grade: str(row.nameGrade) || str(row.grade) || str(row.productName),
    tradeName: str(row.tradeName) || str(row.productName),
    technicalName: str(row.technicalName),
    lotNumber: str(row.lotNumber) || str(row.batchOrLot),
    batchNumber: str(row.batchNumber) || str(row.batchOrLot),
    batchOrLot: str(row.batchOrLot) || str(row.batchNumber) || str(row.lotNumber),
    manufacturer: str(row.manufacturer) || str(row.manufacturerName),
    producer: str(row.producer) || str(row.producerName),
    mfgDate: str(row.mfgDate),
    expiryDate: str(row.expiryDate),
    quantity: str(row.quantity) || str(row.stockQuantity) || str(row.detainedQty),
    unit: str(row.unit),
    estimatedValue: str(row.estimatedValue),
  }));

  return {
    sourceKind: 'stop_sale',
    sourceId: order.id,
    sourceLabel: `Stop Sale ${order.order_number || order.order_date}`,
    commodity: order.commodity,
    firmName,
    dealerName,
    dealerAddress,
    licenceNumber,
    orderNumber: order.order_number || str(payload.orderNumber),
    orderDate: order.order_date || str(payload.orderDate) || str(payload.noticeDate),
    observations: str(payload.observations) || str(payload.defects) || str(payload.groundOfAction),
    products,
  };
}

export function extractInspectionPrefill(inspection: InspectionRow): ChainedPrefillData {
  const findings = (inspection.findings_json ?? {}) as Record<string, unknown>;
  const firmName = str(inspection.firm_name) || str(findings.firmName) || str(findings.dealerName);
  const dealerName = str(findings.proprietorName) || str(findings.dealerName) || firmName;
  const dealerAddress =
    str(findings.address) ||
    str(findings.premisesAddress) ||
    str(findings.village) ||
    buildAddressFromJson(findings);
  const licenceNumber = str(inspection.license_number) || str(findings.licenseNumber) || str(findings.licenceNumber);

  const obsParts = [
    str(findings.observations),
    str(findings.deficiencies),
    str(findings.remarks),
    str(findings.actionTaken),
  ].filter(Boolean);

  return {
    sourceKind: 'inspection',
    sourceId: inspection.id,
    sourceLabel: `Inspection (${inspection.inspection_date})`,
    commodity: inspection.inspection_type,
    firmName,
    dealerName,
    dealerAddress,
    licenceNumber,
    inspectionDate: inspection.inspection_date,
    observations: obsParts.join(' | '),
    products: [],
  };
}

export function setChainedInspectionHandoff(payload: ChainedHandoffPayload): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(HANDOFF_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function peekChainedInspectionHandoff(): ChainedHandoffPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(HANDOFF_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ChainedHandoffPayload;
  } catch {
    return null;
  }
}

export function consumeChainedInspectionHandoff(
  expectedAction?: ChainedTargetAction,
  expectedCommodity?: StatutoryCommodity
): ChainedHandoffPayload | null {
  const payload = peekChainedInspectionHandoff();
  if (!payload) return null;
  if (expectedAction && payload.targetAction !== expectedAction) return null;
  if (expectedCommodity && payload.commodity !== expectedCommodity) return null;
  try {
    window.sessionStorage.removeItem(HANDOFF_STORAGE_KEY);
  } catch {
    // ignore
  }
  return payload;
}

/**
 * Resolves a prefilled value against a dropdown option list that supports
 * an `'Other'` fallback with a companion free-text field.
 */
export function resolveSelectOrOther(
  rawValue: string,
  options: ReadonlyArray<{ value: string }>
): { value: string; other: string } {
  const trimmed = rawValue.trim();
  if (!trimmed) return { value: '', other: '' };
  const exact = options.find((opt) => opt.value.toLowerCase() === trimmed.toLowerCase());
  if (exact && exact.value !== 'Other') {
    return { value: exact.value, other: '' };
  }
  return { value: 'Other', other: trimmed };
}

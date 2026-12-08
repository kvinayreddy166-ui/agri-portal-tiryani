import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { PortalLogo } from '../../../shared/components/ui/PortalLogo';
import {
  Archive,
  AlertTriangle,
  CheckCircle2,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Download,
  Edit2,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../../shared/context/AuthContext';
import { useLanguage } from '../../../shared/context/LanguageContext';
import { ConfirmDialog } from '../../../shared/components/ui/ConfirmDialog';
import { PaginationBar } from './PaginationBar';
import { ToastContainer, useToast } from '../../../shared/components/ui/Toast';
import {
  OfficerCloudSyncService,
  isCoveringLetterSamplePayload,
  type UnifiedOfficerRecord,
} from '../services/officerCloudSyncService';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import {
  OfficerReportExportService,
  type ReportExportOptions,
} from '../services/officerReportExportService';
import type {
  OfficerDocumentArchiveRecord,
  StorageOverviewStats,
  UploadStatus,
} from '../types/officerArchiveTypes';
import type { StatutoryCommodity } from '../../auth/types/officerAuth';
import {
  TELANGANA_DISTRICTS,
  TELANGANA_DISTRICT_MANDAL_MAPPING,
  getMandalsForDistrict,
  getMandalsForDivision,
  normalizeDistrictName,
  normalizeMandalName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';
import {
  getOfficerAccessPolicy,
  resolveDivisionForMandal,
} from '../services/officerJurisdictionService';

type DocumentCommodity = StatutoryCommodity;

const COMMODITY_BADGE_STYLES: Record<DocumentCommodity, string> = {
  fertilizer: 'bg-emerald-100 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800/60',
  pesticide: 'bg-orange-100 text-orange-800 ring-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-800/60',
  seed: 'bg-sky-100 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800/60',
};

/** Indian financial year label (April–March) for a timestamp, e.g. "2025-26". */
function financialYearLabelFromTime(ts: number): string | null {
  if (!ts) return null;
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  return m >= 4
    ? `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    : `${y - 1}-${String(y % 100).padStart(2, '0')}`;
}

function yearOptionSort(a: string, b: string): number {
  const diff = Number(b.slice(0, 4)) - Number(a.slice(0, 4));
  return diff !== 0 ? diff : b.localeCompare(a);
}

const COMMODITY_LABELS: Record<DocumentCommodity, { en: string; te: string }> = {
  fertilizer: { en: 'Fertilizer', te: 'ఎరువు' },
  pesticide: { en: 'Pesticide', te: 'పురుగుమందు' },
  seed: { en: 'Seed', te: 'విత్తనం' },
};

/** Resolves the commodity for a sample document from archive metadata or source module. */
export function getDocumentCommodity(doc: OfficerDocumentArchiveRecord): DocumentCommodity | null {
  const metaCommodity = String((doc.metadata_json as Record<string, unknown> | undefined)?.commodity ?? '').toLowerCase();
  if (metaCommodity === 'fertilizer' || metaCommodity === 'pesticide' || metaCommodity === 'seed') {
    return metaCommodity;
  }
  const moduleName = String(doc.source_module || '').toLowerCase();
  if (moduleName.includes('pesticide') || moduleName.includes('insecticide')) return 'pesticide';
  if (moduleName.includes('seed')) return 'seed';
  if (moduleName.includes('fertilizer') || moduleName.includes('fertiliser') || moduleName === 'covering_letter') return 'fertilizer';
  return null;
}

/** Product labels for a sample document: covering-letter sampleProducts, crop+variety, or statutory productName. */
function getSampleProductLabels(doc: OfficerDocumentArchiveRecord): string[] {
  const meta = doc.metadata_json as Record<string, unknown> | undefined;
  if (!meta) return [];
  const products = meta.sampleProducts;
  if (Array.isArray(products)) {
    const labels = products
      .map((p) => String((p as Record<string, unknown>)?.label ?? '').trim())
      .filter(Boolean);
    if (labels.length > 0) return labels;
  }
  // Statutory forms keep the full form payload — build "Crop — Variety" like covering-letter badges
  const payload = (meta.payload || {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) => vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';
  const crop = pick(meta.cropName, meta.crop, meta.seedName, payload.crop, payload.seedName, payload.cropName);
  const variety = pick(meta.variety, meta.varietyName, meta.kindVariety, payload.variety, payload.varietyName, payload.kindVariety);
  if (crop) return [variety ? `${crop} (${variety})` : crop];
  if (variety) return [variety];
  const tradeName = pick(meta.tradeName, payload.tradeName);
  const pesticideParts = [meta.technicalName ?? payload.technicalName, meta.activeIngredient ?? payload.activeIngredient, meta.formulationType ?? payload.formulationType]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);
  const pesticideLabel = tradeName
    ? (pesticideParts.length ? `${tradeName} (${pesticideParts.join(', ')})` : tradeName)
    : pesticideParts.join(', ');
  if (pesticideLabel) return [pesticideLabel];
  const productName = String(meta.productName ?? '').trim();
  return productName ? [productName] : [];
}

/** Renders commodity + product badges for sample-category documents. */
function SampleDocumentBadges({ doc, t }: { doc: OfficerDocumentArchiveRecord; t: (en: string, te: string) => string }) {
  if (doc.document_category !== 'sample') return null;
  const commodity = getDocumentCommodity(doc);
  const products = getSampleProductLabels(doc);
  if (!commodity && products.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {commodity && (
        <span
          className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase ring-1 ${COMMODITY_BADGE_STYLES[commodity]}`}
          title={t('Sample commodity', 'నమూనా వస్తువు')}
        >
          {t(COMMODITY_LABELS[commodity].en, COMMODITY_LABELS[commodity].te)}
        </span>
      )}
      {products.map((label, index) => (
        <span
          key={`${doc.id}-product-${index}`}
          className="inline-flex max-w-[220px] items-center overflow-hidden rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 ring-1 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800/60"
          title={label}
        >
          <span className="truncate">{label}</span>
        </span>
      ))}
    </span>
  );
}

/** Product labels for a form record: sampleProducts badges, crop+variety, or product fields in details. */
function getRecordProductLabels(record: UnifiedOfficerRecord): string[] {
  const details = (record.details || {}) as Record<string, unknown>;
  const products = details.sampleProducts;
  if (Array.isArray(products)) {
    const labels = products
      .map((p) => String((p as Record<string, unknown>)?.label ?? '').trim())
      .filter(Boolean);
    if (labels.length > 0) return labels;
  }
  const pick = (...vals: unknown[]) => vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';
  const crop = pick(details.cropName, details.crop, details.seedName);
  const variety = pick(details.variety, details.varietyName, details.kindVariety);
  if (crop) return [variety ? `${crop} (${variety})` : crop];
  if (variety) return [variety];
  const tradeName = pick(details.tradeName);
  const pesticideParts = [details.technicalName, details.activeIngredient, details.formulationType]
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);
  const pesticideLabel = tradeName
    ? (pesticideParts.length ? `${tradeName} (${pesticideParts.join(', ')})` : tradeName)
    : pesticideParts.join(', ');
  const product = pick(
    details.productName,
    details.fertilizerName,
    pesticideLabel,
    details.activeIngredient,
    details.insecticideCommonName,
    details.nameGrade,
    details.insecticideName,
    details.product
  );
  return product ? [product] : [];
}

/** Renders product badges (crop — variety / fertilizer / technical name) on form-record cards. */
function RecordProductBadges({ record }: { record: UnifiedOfficerRecord }) {
  const labels = getRecordProductLabels(record);
  if (labels.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {labels.map((label, index) => (
        <span
          key={`${record.id}-product-${index}`}
          className="inline-flex max-w-[220px] items-center overflow-hidden rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-800 ring-1 ring-violet-200 dark:bg-violet-950/50 dark:text-violet-300 dark:ring-violet-800/60"
          title={label}
        >
          <span className="truncate">{label}</span>
        </span>
      ))}
    </span>
  );
}

/** Code number for a form record: statutory "Code No. of sample" fields, falling back to the reference number. */
function getRecordCodeNo(record: UnifiedOfficerRecord): string {
  const details = (record.details || {}) as Record<string, unknown>;
  const nested = (details.form || details.data || {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) =>
    vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';
  return pick(
    details.codeNo,
    details.codeNumber,
    details.sampleCode,
    details.cdaCode,
    details.sampleSerialNumber,
    details.no,
    nested.codeNo,
    nested.codeNumber,
    nested.sampleCode,
    record.referenceNumber
  );
}

/** Batch / lot number for a form record: statutory batch fields, falling back to nested form payloads. */
function getRecordBatchNo(record: UnifiedOfficerRecord): string {
  const details = (record.details || {}) as Record<string, unknown>;
  const nested = (details.form || details.data || {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) =>
    vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';
  return pick(
    details.batchNo,
    details.batchNumber,
    details.batchLotNumber,
    details.lotNo,
    details.batchDetails,
    nested.batchNo,
    nested.batchNumber,
    nested.batchLotNumber,
    nested.lotNo,
    nested.batchDetails
  );
}

/** Code number for an archived document: document_number first, then metadata code/sample fields. */
function getDocCodeNo(doc: OfficerDocumentArchiveRecord): string {
  const meta = (doc.metadata_json || {}) as Record<string, unknown>;
  const pick = (...vals: unknown[]) =>
    vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';
  return pick(
    doc.document_number,
    meta.codeNo,
    meta.codeNumber,
    meta.sampleCode,
    meta.cdaCode,
    meta.sampleSerialNumber,
    meta.referenceNumber
  );
}

type SavedRecordsCategoryFilter =
  | 'all'
  | 'stop_sales'
  | 'seizures'
  | 'scn_memos'
  | 'inspection'
  | 'sample'
  | 'tour_diary';

const normalizeSavedCategoryText = (value: unknown) =>
  String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// --- Location (district / mandal) filter helpers -------------------------
// Records and document metadata store location under many different keys
// (district, manualDistrict, payload.district, form.mandal, ...). Scan the
// whole object recursively so every variant is found.

const squashLocationKey = (value: unknown) =>
  String(value ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

const normalizeMandalKey = (value: unknown) => {
  const canonical = normalizeMandalName(String(value ?? ''));
  return squashLocationKey(canonical);
};

const KNOWN_DISTRICT_KEYS = new Set(
  TELANGANA_DISTRICTS.map((d) => squashLocationKey(normalizeDistrictName(d)))
);

const KNOWN_MANDAL_KEYS = new Set(
  Object.values(TELANGANA_DISTRICT_MANDAL_MAPPING)
    .flat()
    .map((m) => normalizeMandalKey(m))
);

// Canonical display name per mandal (first mapping entry wins, dedupes the
// "Hanamkonda" alias key that repeats "Hanumakonda" mandals).
const MANDAL_DISPLAY_NAMES = new Map<string, string>();
Object.values(TELANGANA_DISTRICT_MANDAL_MAPPING)
  .flat()
  .forEach((m) => {
    const k = normalizeMandalKey(m);
    if (!MANDAL_DISPLAY_NAMES.has(k)) MANDAL_DISPLAY_NAMES.set(k, m);
  });

function isKnownDistrictName(value: string): boolean {
  return KNOWN_DISTRICT_KEYS.has(squashLocationKey(normalizeDistrictName(value)));
}

function collectLocationValues(source: unknown, keyPattern: RegExp, depth = 0): string[] {
  if (depth > 5 || source == null || typeof source !== 'object') return [];
  if (Array.isArray(source)) {
    return source.flatMap((item) => collectLocationValues(item, keyPattern, depth + 1));
  }
  const out: string[] = [];
  for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
    if (keyPattern.test(key)) {
      if (typeof value === 'string' && value.trim()) out.push(value.trim());
      else if (typeof value === 'number') out.push(String(value));
    }
    if (value && typeof value === 'object') {
      out.push(...collectLocationValues(value, keyPattern, depth + 1));
    }
  }
  return out;
}

/**
 * Extracts district/mandal candidates from a metadata/details object plus an
 * optional "Mandal, District" style location string. Location segments are only
 * trusted when they resolve to a known Telangana district/mandal, so labels
 * like "Field Inspection" or "Local Storage" never produce false matches.
 */
const IGNORED_LOCATION_VALUE_RE = /^(others?|district\s*hq|n\/a|unspecified|local\s*storage|field\s*inspection)$/i;

function isValidLocationValue(value: string): boolean {
  const trimmed = value.trim();
  return Boolean(trimmed) && !IGNORED_LOCATION_VALUE_RE.test(trimmed);
}

export function getLocationCandidates(meta: unknown, location?: string | null) {
  const districts = collectLocationValues(meta, /^(?:manual)?district$/i).filter(isValidLocationValue);
  if (districts.length === 0) {
    districts.push(...collectLocationValues(meta, /district/i).filter(isValidLocationValue));
  }
  const mandals = collectLocationValues(meta, /mandal/i)
    .filter(isValidLocationValue)
    .map((m) => normalizeMandalName(m));
  const extraLocations = [
    ...collectLocationValues(meta, /^(location|place|premisesLocation|placeOfCollection|manualPlaceOfCollection)$/i),
    ...(location ? [location] : []),
  ];
  for (const loc of extraLocations) {
    for (const segment of loc.split(',')) {
      const seg = segment.trim();
      if (!isValidLocationValue(seg)) continue;
      if (isKnownDistrictName(seg)) districts.push(seg);
      if (KNOWN_MANDAL_KEYS.has(normalizeMandalKey(seg))) mandals.push(normalizeMandalName(seg));
    }
  }
  return { districts, mandals };
}

function districtMatchesFilter(candidates: string[], filter: string): boolean {
  const target = squashLocationKey(normalizeDistrictName(filter));
  return candidates.some((c) => squashLocationKey(normalizeDistrictName(c)) === target);
}

function mandalMatchesFilter(candidates: string[], filter: string): boolean {
  const target = normalizeMandalKey(filter);
  return candidates.some((c) => normalizeMandalKey(c) === target);
}

export function matchesLocationFilters(
  meta: unknown,
  location: string | null | undefined,
  districtFilter: string,
  mandalFilter: string
): boolean {
  if (districtFilter === 'all' && mandalFilter === 'all') return true;
  const { districts, mandals } = getLocationCandidates(meta, location);

  if (mandalFilter !== 'all' && !mandalMatchesFilter(mandals, mandalFilter)) {
    return false;
  }

  if (districtFilter !== 'all') {
    if (districts.length > 0) {
      if (!districtMatchesFilter(districts, districtFilter)) return false;
    } else {
      const allowedMandalKeys = new Set(getMandalsForDistrict(districtFilter).map(normalizeMandalKey));
      const inferredInDistrict = mandals.some((m) => allowedMandalKeys.has(normalizeMandalKey(m)));
      if (!inferredInDistrict) return false;
    }
  }

  return true;
}

export function matchesDivisionFilter(
  meta: unknown,
  location: string | null | undefined,
  divisionFilter: string,
  districtFilter = 'all'
): boolean {
  if (!divisionFilter || divisionFilter === 'all') return true;
  const targetKey = squashLocationKey(divisionFilter);

  const explicitDivisions = collectLocationValues(meta, /^(?:manual)?division$/i).filter(isValidLocationValue);
  if (explicitDivisions.length > 0) {
    return explicitDivisions.some((d) => squashLocationKey(d) === targetKey);
  }

  const { districts, mandals } = getLocationCandidates(meta, location);
  const rawDistrict = districts[0] ? normalizeDistrictName(districts[0]) : '';
  const resolvedDistrict =
    rawDistrict ||
    (mandals[0] ? resolveDistrictForMandal(mandals[0]) : '') ||
    (districtFilter !== 'all' ? normalizeDistrictName(districtFilter) : '');

  if (mandals.length > 0) {
    const resolvedDivision = resolveDivisionForMandal(resolvedDistrict, mandals[0]);
    if (resolvedDivision && squashLocationKey(resolvedDivision) === targetKey) {
      return true;
    }
    const allowedMandalKeys = new Set(getMandalsForDivision(divisionFilter).map(normalizeMandalKey));
    return mandals.some((m) => allowedMandalKeys.has(normalizeMandalKey(m)));
  }

  return false;
}

/**
 * Aggregates KPI storage overview metrics for a filtered list of documents so
 * all data cards update live whenever filters change.
 */
export function computeStorageOverviewFromDocuments(
  docs: OfficerDocumentArchiveRecord[]
): StorageOverviewStats {
  let totalOriginalBytes = 0;
  let totalStoredBytes = 0;
  let totalPdfs = 0;
  let totalDocx = 0;
  let successfullyUploaded = 0;
  let pendingUploads = 0;
  let failedUploads = 0;

  for (const doc of docs) {
    const orig = Number(doc.original_size_bytes ?? doc.original_size) || 0;
    const stored = Number(doc.stored_size_bytes ?? doc.stored_size) || orig;
    totalOriginalBytes += orig;
    totalStoredBytes += stored;
    if (doc.file_format === 'pdf') totalPdfs += 1;
    else if (doc.file_format === 'docx') totalDocx += 1;

    if (doc.upload_status === 'saved_to_cloud') successfullyUploaded += 1;
    else if (doc.upload_status === 'upload_failed') failedUploads += 1;
    else pendingUploads += 1;
  }

  const storageSavedBytes = Math.max(0, totalOriginalBytes - totalStoredBytes);
  const compressionPercentage =
    totalOriginalBytes > 0
      ? Math.round((storageSavedBytes / totalOriginalBytes) * 100)
      : 0;

  return {
    totalDocuments: docs.length,
    totalStorageBytes: totalStoredBytes || totalOriginalBytes,
    totalOriginalBytes,
    totalStoredBytes,
    storageSavedBytes,
    compressionPercentage,
    totalPdfs,
    totalDocx,
    successfullyUploaded,
    pendingUploads,
    failedUploads,
  };
}

export function parseRecordsHubDate(value?: string | null): number {
  if (!value) return 0;
  const trimmed = value.trim();
  if (!trimmed) return 0;
  const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return new Date(year, month - 1, day).getTime();
    }
  }
  const ymd = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])).getTime();
  }
  const parsed = new Date(trimmed).getTime();
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function matchesQuickDateFilter(
  itemTime: number,
  dateFilter: 'all' | 'today' | '7days' | '30days',
  now = Date.now()
): boolean {
  if (dateFilter === 'all') return true;
  if (!itemTime) return false;
  const nowDate = new Date(now);
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const oneDay = 24 * 60 * 60 * 1000;
  if (dateFilter === 'today') return itemTime >= startOfToday && itemTime < startOfToday + oneDay;
  if (dateFilter === '7days') return itemTime >= startOfToday - 6 * oneDay && itemTime < startOfToday + oneDay;
  if (dateFilter === '30days') return itemTime >= startOfToday - 29 * oneDay && itemTime < startOfToday + oneDay;
  return true;
}

export function getLabOrEnforcementGroupTitle(record: UnifiedOfficerRecord): { title: string; te: string } {
  if (getRecordSavedCategory(record) === 'stop_sales') {
    return { title: 'Enforcement', te: 'అమలు వివరాలు' };
  }
  return { title: 'Lab Details', te: 'ల్యాబ్ వివరాలు' };
}

/**
 * Derives UnifiedOfficerRecord entries from archived non-covering-letter documents
 * (statutory sample forms, orders, notices, inspections) that are not already
 * represented in the cloud/local records tables.
 */
export function deriveRecordsFromArchivedDocuments(
  documents: OfficerDocumentArchiveRecord[],
  existingRecords: UnifiedOfficerRecord[]
): UnifiedOfficerRecord[] {
  const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const pick = (...vals: unknown[]) => vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';

  const seenKeys = new Set<string>();
  const registerKey = (
    category: UnifiedOfficerRecord['category'],
    subType: string,
    commodity: string,
    referenceNumber: string,
    entityName: string,
    recordDate: string
  ) => {
    const refNorm = norm(referenceNumber);
    if (category === 'sample') {
      if (refNorm && refNorm !== 'n/a') {
        seenKeys.add(`sample:${commodity}:${refNorm}`);
      }
      seenKeys.add(`sample-entity:${commodity}:${refNorm}:${norm(entityName)}:${norm(recordDate)}`);
      return;
    }
    if (category === 'order') {
      seenKeys.add(`order:${norm(subType)}:${commodity}:${refNorm}:${norm(entityName)}`);
      return;
    }
    seenKeys.add(`inspection:${commodity}:${refNorm}:${norm(entityName)}:${norm(recordDate)}`);
  };

  for (const rec of existingRecords) {
    registerKey(rec.category, rec.subType, rec.commodity, rec.referenceNumber, rec.entityName, rec.recordDate);
  }

  const derived: UnifiedOfficerRecord[] = [];
  for (const doc of documents) {
    const mod = String(doc.source_module || '').toLowerCase();
    const docNameLower = String(doc.document_name || '').toLowerCase();
    if (
      mod.includes('covering_letter') ||
      mod.includes('coveringletter') ||
      docNameLower.includes('covering_letter') ||
      docNameLower.includes('covering letter') ||
      isCoveringLetterSamplePayload(doc.metadata_json)
    ) {
      continue;
    }

    if (
      doc.document_category !== 'sample' &&
      doc.document_category !== 'order' &&
      doc.document_category !== 'notice' &&
      doc.document_category !== 'inspection'
    ) {
      continue;
    }

    const meta = (doc.metadata_json && typeof doc.metadata_json === 'object' ? doc.metadata_json : {}) as Record<string, unknown>;
    const payload = (meta.payload && typeof meta.payload === 'object' ? meta.payload : {}) as Record<string, unknown>;
    const commodity: StatutoryCommodity = getDocumentCommodity(doc) ?? 'fertilizer';
    const { districts, mandals } = getLocationCandidates(meta, null);
    const locationText = [mandals[0], districts[0]].filter(Boolean).join(', ');

    if (doc.document_category === 'sample') {
      const referenceNumber =
        pick(doc.document_number, meta.codeNo, meta.sampleCode, payload.codeNumber, payload.sampleCode, payload.codeNo) ||
        doc.document_name;
      const entityName = pick(meta.firmName, meta.dealerName, payload.dealerName, payload.firmName) || 'N/A';
      const recordDate =
        pick(meta.samplingDate, payload.samplingDate, payload.date, doc.document_date) ||
        String(doc.created_at || '').slice(0, 10);
      const refNorm = norm(referenceNumber);
      const dedupeKey =
        refNorm && refNorm !== 'n/a' && refNorm !== norm(doc.document_name)
          ? `sample:${commodity}:${refNorm}`
          : `sample-entity:${commodity}:${refNorm}:${norm(entityName)}:${norm(recordDate)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      derived.push({
        id: `archive-rec-${doc.id}`,
        source: 'cloud',
        category: 'sample',
        subType: commodity,
        commodity,
        title: `${commodity.toUpperCase()} SAMPLE`,
        referenceNumber,
        entityName,
        recordDate,
        location: locationText || 'N/A',
        details: meta,
        synced: doc.upload_status === 'saved_to_cloud',
        createdAt: doc.created_at || recordDate,
        officerId: doc.user_id ?? null,
      });
      continue;
    }

    if (doc.document_category === 'inspection') {
      const referenceNumber =
        pick(
          doc.document_number,
          meta.licenceNumber,
          meta.licenseNumber,
          meta.licenceNo,
          meta.licenseNo,
          payload.licenceNumber,
          payload.licenseNumber,
          payload.licenceNo,
          payload.licenseNo
        ) || 'N/A';
      const entityName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
      const recordDate =
        pick(doc.document_date, meta.inspectionDate, payload.inspectionDate) ||
        String(doc.created_at || '').slice(0, 10);
      const dedupeKey = `inspection:${commodity}:${norm(referenceNumber)}:${norm(entityName)}:${norm(recordDate)}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      derived.push({
        id: `archive-rec-${doc.id}`,
        source: 'cloud',
        category: 'inspection',
        subType: commodity,
        commodity,
        title: `${commodity.toUpperCase()} DEALER INSPECTION`,
        referenceNumber,
        entityName,
        recordDate,
        location: locationText || 'Field Inspection',
        details: meta,
        synced: doc.upload_status === 'saved_to_cloud',
        createdAt: doc.created_at || recordDate,
        officerId: doc.user_id ?? null,
      });
      continue;
    }

    // Order / Notice
    const savedCategory = getDocumentSavedCategory(doc);
    const subType =
      mod.includes('seizure') || savedCategory === 'seizures'
        ? 'seizure'
        : mod.includes('revoc')
          ? 'revocation'
          : mod.includes('stop_sale') || savedCategory === 'stop_sales'
            ? 'stop_sale'
            : doc.document_category === 'notice' || mod.includes('show_cause') || savedCategory === 'scn_memos'
              ? 'show_cause'
              : doc.source_module || 'stop_sale';
    const referenceNumber =
      pick(doc.document_number, meta.orderNumber, meta.noticeNumber, meta.memoNumber, meta.refNumber, payload.orderNumber, payload.noticeNumber) ||
      doc.document_name;
    const entityName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
    const recordDate =
      pick(doc.document_date, meta.noticeDate, meta.orderDate, payload.noticeDate, payload.orderDate) ||
      String(doc.created_at || '').slice(0, 10);
    const dedupeKey = `order:${norm(subType)}:${commodity}:${norm(referenceNumber)}:${norm(entityName)}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    derived.push({
      id: `archive-rec-${doc.id}`,
      source: 'cloud',
      category: 'order',
      subType,
      commodity,
      title: `${subType.replace(/_/g, ' ').toUpperCase()} - ${commodity.toUpperCase()}`,
      referenceNumber,
      entityName,
      recordDate,
      location: locationText || 'N/A',
      details: { ...meta, archivedDocumentId: doc.id },
      synced: doc.upload_status === 'saved_to_cloud',
      createdAt: doc.created_at || recordDate,
      officerId: doc.user_id ?? null,
    });
  }

  return derived;
}

export function getRecordSavedCategory(record: UnifiedOfficerRecord): string {
  if (record.category !== 'order') return record.category;

  const subType = normalizeSavedCategoryText(record.subType);
  if (subType.includes('seizure')) return 'seizures';
  if (subType.includes('showcause') || subType === 'scn' || subType.includes('memo') || subType === 'notice') {
    return 'scn_memos';
  }
  if (subType.includes('stopsale') || subType.includes('revocation') || subType === 'revoke') {
    return 'stop_sales';
  }

  const title = normalizeSavedCategoryText(record.title);
  if (title.includes('seizure')) return 'seizures';
  if (title.includes('showcause') || title.includes('scn')) return 'scn_memos';
  if (title.includes('stopsale') || title.includes('revocation')) return 'stop_sales';
  return 'order';
}

export function getDocumentSavedCategory(doc: OfficerDocumentArchiveRecord): string {
  const category = doc.document_category;
  if (category !== 'order' && category !== 'notice') return category;

  const sourceModule = normalizeSavedCategoryText(doc.source_module);
  if (sourceModule.includes('showcause')) return 'scn_memos';
  if (sourceModule.includes('seizure')) return 'seizures';
  if (sourceModule.includes('stopsale') || sourceModule.includes('revocation')) return 'stop_sales';

  const searchableText = normalizeSavedCategoryText(
    [doc.document_name, doc.original_filename, doc.document_number, JSON.stringify(doc.metadata_json ?? {})]
      .filter(Boolean)
      .join(' ')
  );
  if (searchableText.includes('showcause')) return 'scn_memos';
  if (searchableText.includes('seizure')) return 'seizures';
  if (searchableText.includes('stopsale') || searchableText.includes('revocation')) return 'stop_sales';

  return category === 'notice' ? 'scn_memos' : category;
}

export function getEnforcementTrackerHref(categoryFilter: string): string | null {
  if (categoryFilter === 'scn_memos') return '/officer-toolkit/supervisor-dashboard?view=tracker&tab=scn';
  if (categoryFilter === 'stop_sales' || categoryFilter === 'seizures') {
    return '/officer-toolkit/supervisor-dashboard?view=tracker&tab=scorecards';
  }
  return null;
}

export const RECORD_ADDRESS_KEY_RE =
  /^(dealer_?address|firm_?address|party_?address|premises_?address|office_?address|address_?lines|address)$/i;
const RECORD_ADDRESS_PREFERRED_KEYS = [
  'dealerAddress',
  'dealer_address',
  'firmAddress',
  'firm_address',
  'premisesAddress',
  'address',
];

function stringifyAddressValue(val: unknown): string {
  if (Array.isArray(val)) return val.map((v) => String(v ?? '').trim()).filter(Boolean).join(', ');
  return String(val ?? '').trim();
}

/** Finds the dealer/firm address inside a record's details (incl. nested form/data/payload). */
export function findRecordAddress(details: Record<string, unknown> | null | undefined): string {
  if (!details || typeof details !== 'object') return '';
  const objects: Record<string, unknown>[] = [details];
  for (const key of ['form', 'data', 'payload']) {
    const nested = details[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      objects.push(nested as Record<string, unknown>);
    }
  }
  for (const preferred of RECORD_ADDRESS_PREFERRED_KEYS) {
    for (const obj of objects) {
      const text = stringifyAddressValue(obj[preferred]);
      if (text) return text;
    }
  }
  for (const obj of objects) {
    for (const [key, val] of Object.entries(obj)) {
      if (RECORD_ADDRESS_KEY_RE.test(key)) {
        const text = stringifyAddressValue(val);
        if (text) return text;
      }
    }
  }
  return '';
}

const RECORD_LICENCE_PREFERRED_KEYS = [
  'licenceNumber',
  'licenceNo',
  'licenseNumber',
  'licenseNo',
  'licence_number',
  'license_number',
  'authorizationNumber',
  'authorizationNo',
  'authorization_number',
  'authorisationNumber',
  'formA2Number',
];
const RECORD_LICENCE_KEY_RE = /licen[cs]e.*(number|no)|authori[sz]ation.*(number|no)|forma2/i;

const RECORD_NOTICE_PREFERRED_KEYS = [
  'noticeNo',
  'noticeNumber',
  'notice_no',
  'notice_number',
  'stopSaleNoticeNo',
  'stopSaleNoticeNumber',
  'originalNoticeNo',
  'originalNoticeNumber',
];
const RECORD_NOTICE_KEY_RE = /(stop.*sale.*notice|original.*notice|notice.*(number|no))/i;

/** Finds a labelled field inside a record's details (incl. nested form/data/payload). */
function findRecordField(
  details: Record<string, unknown> | null | undefined,
  preferredKeys: string[],
  keyRe: RegExp
): { key: string; value: string } | null {
  if (!details || typeof details !== 'object') return null;
  const objects: Record<string, unknown>[] = [details];
  for (const key of ['form', 'data', 'payload']) {
    const nested = details[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      objects.push(nested as Record<string, unknown>);
    }
  }
  for (const preferred of preferredKeys) {
    for (const obj of objects) {
      const text = stringifyAddressValue(obj[preferred]);
      if (text) return { key: preferred, value: text };
    }
  }
  for (const obj of objects) {
    for (const [key, val] of Object.entries(obj)) {
      if (keyRe.test(key)) {
        const text = stringifyAddressValue(val);
        if (text) return { key, value: text };
      }
    }
  }
  return null;
}

/** Finds the dealer licence/authorization number inside a record's details (incl. nested form/data/payload). */
export function findRecordLicence(details: Record<string, unknown> | null | undefined): { key: string; value: string } | null {
  return findRecordField(details, RECORD_LICENCE_PREFERRED_KEYS, RECORD_LICENCE_KEY_RE);
}

/** Finds the original stop-sale notice number referenced by a revocation record. */
export function findRecordNoticeNo(details: Record<string, unknown> | null | undefined): { key: string; value: string } | null {
  return findRecordField(details, RECORD_NOTICE_PREFERRED_KEYS, RECORD_NOTICE_KEY_RE);
}

export function OfficerRecordsHub() {
  const { user, officerProfile, isAdminUser, isElevatedOfficerUser, isOfficerUser } = useAuth();
  const { t } = useLanguage();
  const toast = useToast();

  const accessPolicy = useMemo(
    () =>
      getOfficerAccessPolicy({
        isAdminUser,
        isElevatedOfficerUser,
        isOfficerUser,
        officerProfile,
      }),
    [isAdminUser, isElevatedOfficerUser, isOfficerUser, officerProfile]
  );

  // Documents view (Records moved to Officer Command Center)
  const activeTab = 'documents' as 'documents' | 'records';

  // Display Mode: 'list' (default as requested) vs 'grid'
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');

  // R2 Document Archive State
  const [documents, setDocuments] = useState<OfficerDocumentArchiveRecord[]>([]);
  const [storageStats, setStorageStats] = useState<StorageOverviewStats>({
    totalDocuments: 0,
    totalStorageBytes: 0,
    totalOriginalBytes: 0,
    totalStoredBytes: 0,
    storageSavedBytes: 0,
    compressionPercentage: 0,
    totalPdfs: 0,
    totalDocx: 0,
    successfullyUploaded: 0,
    pendingUploads: 0,
    failedUploads: 0,
  });
  const [retryingQueue, setRetryingQueue] = useState(false);
  const [uploadingDocId, setUploadingDocId] = useState<string | null>(null);

  // Form Records State (existing)
  const [records, setRecords] = useState<UnifiedOfficerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingRecords, setSyncingRecords] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null);
  const [clearSpinning, setClearSpinning] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<SavedRecordsCategoryFilter>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [commodityFilter, setCommodityFilter] = useState<'all' | StatutoryCommodity>('all');
  const [districtFilter, setDistrictFilter] = useState<string>('all');
  const [divisionFilter, setDivisionFilter] = useState<string>('all');
  const [mandalFilter, setMandalFilter] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [syncFilter, setSyncFilter] = useState<'all' | 'cloud' | 'pending'>('all');

  // Modals
  const [selectedRecord, setSelectedRecord] = useState<UnifiedOfficerRecord | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{ doc: OfficerDocumentArchiveRecord; url: string | null } | null>(null);

  // Mobile browsers (especially iOS Safari) cannot render PDFs/DOCX inside iframes
  const isMobileDevice = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
        (typeof window !== 'undefined' && window.innerWidth < 768)),
    []
  );
  const [renameDoc, setRenameDoc] = useState<OfficerDocumentArchiveRecord | null>(null);
  const [renameInput, setRenameInput] = useState('');
  const [recordToDelete, setRecordToDelete] = useState<UnifiedOfficerRecord | null>(null);
  const [docToDelete, setDocToDelete] = useState<OfficerDocumentArchiveRecord | null>(null);

  // Admin bulk selection — item ids match mergedItems (`doc-<id>` / `rec-<id>`)
  const [selectedItemIds, setSelectedItemIds] = useState<Set<string>>(new Set());
  const [bulkDeleteTargets, setBulkDeleteTargets] = useState<Array<{
    kind: 'document' | 'record';
    doc?: OfficerDocumentArchiveRecord;
    record?: UnifiedOfficerRecord;
    label: string;
  }> | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);
  const [exportingType, setExportingType] = useState<'excel' | 'pdf' | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsExportMenuOpen(false);
      }
    };
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setIsExportMenuOpen(false);
      }
    };
    if (isExportMenuOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isExportMenuOpen]);

  const loadAllData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      if (!accessPolicy.canViewOfficerData) {
        setDocuments([]);
        setRecords([]);
        setStorageStats({
          totalDocuments: 0,
          totalStorageBytes: 0,
          totalOriginalBytes: 0,
          totalStoredBytes: 0,
          storageSavedBytes: 0,
          compressionPercentage: 0,
          totalPdfs: 0,
          totalDocx: 0,
          successfullyUploaded: 0,
          pendingUploads: 0,
          failedUploads: 0,
        });
        return;
      }

      // 1. Check genuine Cloudflare R2 health (never display static active)
      await OfficerDocumentArchiveService.checkR2StorageHealth();

      // 2. Fetch Archived Documents & Storage Overview
      const [docsData, statsData, formsData] = await Promise.all([
        OfficerDocumentArchiveService.fetchOfficerDocuments(),
        OfficerDocumentArchiveService.getStorageOverview(),
        OfficerCloudSyncService.fetchAllOfficerRecords(),
      ]);

      setDocuments(docsData);
      setStorageStats(statsData);
      setRecords(formsData);
    } catch (err) {
      console.error('Failed to load officer archives:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [accessPolicy.canViewOfficerData]);

  useEffect(() => {
    OfficerDocumentArchiveService.initBackgroundSync();
    void loadAllData();

    const handleDocumentArchived = () => {
      void loadAllData(true);
    };

    window.addEventListener('agronix:officer_document_archived', handleDocumentArchived);
    window.addEventListener('agronix:officer_document_synced', handleDocumentArchived);

    const handleLogout = () => {
      setDocuments([]);
      setRecords([]);
      setStorageStats({
        totalDocuments: 0,
        totalStorageBytes: 0,
        totalOriginalBytes: 0,
        totalStoredBytes: 0,
        storageSavedBytes: 0,
        compressionPercentage: 0,
        totalPdfs: 0,
        totalDocx: 0,
        successfullyUploaded: 0,
        pendingUploads: 0,
        failedUploads: 0,
      });
      void loadAllData(true);
    };

    window.addEventListener('agronix:officer_user_logout', handleLogout);

    return () => {
      window.removeEventListener('agronix:officer_document_archived', handleDocumentArchived);
      window.removeEventListener('agronix:officer_document_synced', handleDocumentArchived);
      window.removeEventListener('agronix:officer_user_logout', handleLogout);
    };
  }, [loadAllData]);

  // Handle Retry of Failed Uploads
  const handleRetryFailedUploads = async () => {
    setRetryingQueue(true);
    try {
      const res = await OfficerDocumentArchiveService.retryFailedUploads();
      await loadAllData(true);
      const detail = res.errors && res.errors.length > 0 ? `\n\n${res.errors.slice(0, 3).join('\n')}` : '';
      toast.showInfo(
        t(`Retry finished: ${res.succeeded} uploaded, ${res.failed} remaining.`, `రీట్రై ముగిసింది: ${res.succeeded} అప్‌లోడ్ అయ్యాయి, ${res.failed} మిగిలి ఉన్నాయి.`),
        detail ? res.errors!.slice(0, 3).join('\n') : undefined,
        8000
      );
    } catch (err) {
      console.error('Retry failed:', err);
    } finally {
      setRetryingQueue(false);
    }
  };

  // Combine cloud/local records with non-covering-letter archived documents
  const allRecords = useMemo(
    () => [...records, ...deriveRecordsFromArchivedDocuments(documents, records)],
    [documents, records]
  );

  // Sync status for local (not-yet-cloud) form records
  const pendingSyncCount = useMemo(() => allRecords.filter((r) => !r.synced).length, [allRecords]);
  const enforcementTrackerHref = getEnforcementTrackerHref(categoryFilter);

  // Manual "Sync now" — re-push every local-only record to Supabase
  const handleSyncNow = async () => {
    const localRecords = records.filter((r) => !r.synced);
    if (localRecords.length === 0 || syncingRecords) return;
    setSyncingRecords(true);
    setSyncFeedback(null);
    let succeeded = 0;
    let failed = 0;
    for (const record of localRecords) {
      try {
        const res = await OfficerCloudSyncService.resyncLocalRecord(record);
        if (res?.syncedToCloud) succeeded += 1;
        else failed += 1;
      } catch {
        failed += 1;
      }
    }
    setSyncingRecords(false);
    setSyncFeedback(
      t(
        `Sync complete: ${succeeded} record(s) backed up to cloud${failed > 0 ? `, ${failed} still pending` : ''}.`,
        `సింక్ పూర్తయింది: ${succeeded} రికార్డులు క్లౌడ్‌కు బ్యాకప్ అయ్యాయి${failed > 0 ? `, ${failed} ఇంకా పెండింగ్` : ''}.`
      )
    );
    await loadAllData(true);
  };

  // Document Management Actions
  const handlePreview = async (doc: OfficerDocumentArchiveRecord) => {
    // Open the modal immediately — the blob URL resolves in the background
    // so the user gets instant feedback instead of a dead-feeling tap.
    setPreviewDoc({ doc, url: null });
    try {
      const url = await OfficerDocumentArchiveService.previewDocument(doc);
      setPreviewDoc((current) => {
        if (current?.doc.id !== doc.id) {
          // Modal was closed or swapped while fetching — don't leak the blob URL
          URL.revokeObjectURL(url);
          return current;
        }
        return { doc, url };
      });
    } catch (error) {
      setPreviewDoc((current) => (current?.doc.id === doc.id ? null : current));
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('[Preview Error]', error);
      toast.showError(
        t('Preview unavailable', 'ప్రివ్యూ అందుబాటులో లేదు'),
        t(
          `Unable to load document preview: ${errorMsg}. You can still download the file.`,
          `పత్రం ప్రివ్యూ లోడ్ చేయడం సాధ్యపడలేదు: ${errorMsg}. మీరు ఫైల్‌ను డౌన్‌లోడ్ చేసుకోవచ్చు.`
        )
      );
    }
  };

  const handleDownload = async (doc: OfficerDocumentArchiveRecord) => {
    try {
      await OfficerDocumentArchiveService.downloadDocument(doc);
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      console.error('[Download Error]', error);
      toast.showError(t('Download failed', 'డౌన్‌లోడ్ విఫలమైంది'), errorMsg);
    }
  };

  // Upload a single locally stored document to the cloud on demand
  const handleUploadToCloud = async (doc: OfficerDocumentArchiveRecord) => {
    setUploadingDocId(doc.id);
    try {
      const res = await OfficerDocumentArchiveService.uploadDocumentToCloud(doc);
      if (res.success) {
        setDocuments((prev) =>
          prev.map((d) => (d.id === doc.id ? { ...d, upload_status: 'saved_to_cloud' as UploadStatus } : d))
        );
        const newStats = await OfficerDocumentArchiveService.getStorageOverview();
        setStorageStats(newStats);
      } else {
        toast.showError(
          t('Upload failed', 'అప్‌లోడ్ విఫలమైంది'),
          res.message || t('Upload to cloud failed. Please try again.', 'క్లౌడ్‌కు అప్‌లోడ్ విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.')
        );
      }
    } catch (err) {
      console.error('Upload to cloud failed:', err);
      toast.showError(t('Upload failed', 'అప్‌లోడ్ విఫలమైంది'), t('Upload to cloud failed. Please try again.', 'క్లౌడ్‌కు అప్‌లోడ్ విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.'));
    } finally {
      setUploadingDocId(null);
    }
  };

  const handleSaveRename = async () => {
    if (!renameDoc || !renameInput.trim()) return;
    try {
      const success = await OfficerDocumentArchiveService.renameDocument(renameDoc.id, renameInput.trim());
      if (success) {
        setDocuments((prev) =>
          prev.map((d) => (d.id === renameDoc.id ? { ...d, document_name: renameInput.trim() } : d))
        );
      }
    } finally {
      setRenameDoc(null);
      setRenameInput('');
    }
  };

  const handleDeleteDocument = async () => {
    if (!docToDelete) return;
    const target = docToDelete;
    setDocToDelete(null);
    setDocuments((prev) => prev.filter((d) => d.id !== target.id));
    setSelectedItemIds((prev) => {
      if (!prev.has(`doc-${target.id}`)) return prev;
      const next = new Set(prev);
      next.delete(`doc-${target.id}`);
      return next;
    });
    try {
      await OfficerDocumentArchiveService.deleteDocument(
        target.id,
        target.object_key,
        target.original_sha256 || target.content_hash
      );
      const newStats = await OfficerDocumentArchiveService.getStorageOverview();
      setStorageStats(newStats);
    } catch {
      // Refresh list if delete failed unexpectedly
      void loadAllData(true);
    }
  };

  const handleDeleteRecord = async () => {
    if (!recordToDelete) return;
    const target = recordToDelete;
    setRecordToDelete(null);
    if (selectedRecord?.id === target.id) {
      setSelectedRecord(null);
    }
    setSelectedItemIds((prev) => {
      if (!prev.has(`rec-${target.id}`)) return prev;
      const next = new Set(prev);
      next.delete(`rec-${target.id}`);
      return next;
    });
    if (target.id.startsWith('archive-rec-')) {
      const docId = target.id.slice('archive-rec-'.length);
      const archivedDoc = documents.find((d) => d.id === docId);
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      try {
        if (archivedDoc) {
          await OfficerDocumentArchiveService.deleteDocument(
            archivedDoc.id,
            archivedDoc.object_key,
            archivedDoc.original_sha256 || archivedDoc.content_hash
          );
          setStorageStats(await OfficerDocumentArchiveService.getStorageOverview());
        }
      } catch {
        void loadAllData(true);
      }
      return;
    }
    setRecords((curr) => curr.filter((r) => r.id !== target.id));
    try {
      await OfficerCloudSyncService.deleteRecord(target);
    } catch {
      void loadAllData(true);
    }
  };

  // ---------- Admin bulk selection & deletion ----------
  const toggleSelectItem = (id: string) => {
    setSelectedItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedItemIds((prev) => {
      const ids = pagedVisibleItems.map((i) => i.id);
      const allSelected = ids.length > 0 && ids.every((id) => prev.has(id));
      if (allSelected) {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      }
      return new Set(ids);
    });
  };

  const handleRequestBulkDelete = () => {
    const targets: NonNullable<typeof bulkDeleteTargets> = [];
    documents.forEach((d) => {
      if (selectedItemIds.has(`doc-${d.id}`)) {
        targets.push({ kind: 'document', doc: d, label: d.document_name });
      }
    });
    allRecords.forEach((r) => {
      if (selectedItemIds.has(`rec-${r.id}`)) {
        targets.push({ kind: 'record', record: r, label: r.referenceNumber || r.entityName || r.title });
      }
    });
    if (targets.length > 0) setBulkDeleteTargets(targets);
  };

  const handleBulkDelete = async () => {
    if (!bulkDeleteTargets || bulkDeleteTargets.length === 0 || bulkDeleting) return;
    setBulkDeleting(true);
    const deletedDocIds = new Set<string>();
    const deletedRecordIds = new Set<string>();
    let failed = 0;
    for (const target of bulkDeleteTargets) {
      try {
        if (target.kind === 'document' && target.doc) {
          const ok = await OfficerDocumentArchiveService.deleteDocument(
            target.doc.id,
            target.doc.object_key,
            target.doc.original_sha256 || target.doc.content_hash
          );
          if (ok === false) {
            failed += 1;
            continue;
          }
          deletedDocIds.add(target.doc.id);
        } else if (target.kind === 'record' && target.record) {
          if (target.record.id.startsWith('archive-rec-')) {
            const docId = target.record.id.slice('archive-rec-'.length);
            const archivedDoc = documents.find((d) => d.id === docId);
            if (archivedDoc) {
              const ok = await OfficerDocumentArchiveService.deleteDocument(
                archivedDoc.id,
                archivedDoc.object_key,
                archivedDoc.original_sha256 || archivedDoc.content_hash
              );
              if (ok === false) {
                failed += 1;
                continue;
              }
              deletedDocIds.add(archivedDoc.id);
            }
            deletedRecordIds.add(target.record.id);
          } else {
            const ok = await OfficerCloudSyncService.deleteRecord(target.record);
            if (ok === false) {
              failed += 1;
              continue;
            }
            deletedRecordIds.add(target.record.id);
          }
        }
      } catch {
        failed += 1;
      }
    }

    const deletedCount = deletedDocIds.size + deletedRecordIds.size;
    if (deletedDocIds.size > 0) {
      setDocuments((prev) => prev.filter((d) => !deletedDocIds.has(d.id)));
    }
    if (deletedRecordIds.size > 0) {
      setRecords((curr) => curr.filter((r) => !deletedRecordIds.has(r.id)));
      setSelectedRecord((curr) => (curr && deletedRecordIds.has(curr.id) ? null : curr));
    }
    try {
      setStorageStats(await OfficerDocumentArchiveService.getStorageOverview());
    } catch {
      // stats refresh is best-effort
    }
    setSelectedItemIds(new Set());
    setBulkDeleteTargets(null);
    setBulkDeleting(false);

    if (deletedCount > 0) {
      toast.showSuccess(
        t('Deleted', 'తొలగించబడింది'),
        t(
          `${deletedCount} item(s) permanently deleted.${failed > 0 ? ` ${failed} could not be deleted.` : ''}`,
          `${deletedCount} అంశాలు శాశ్వతంగా తొలగించబడ్డాయి.${failed > 0 ? ` ${failed} తొలగించలేకపోయాము.` : ''}`
        )
      );
    }
    if (failed > 0 && deletedCount === 0) {
      toast.showError(
        t('Delete failed', 'తొలగింపు విఫలమైంది'),
        t('The selected items could not be deleted.', 'ఎంచుకున్న అంశాలను తొలగించలేకపోయాము.')
      );
    } else if (failed > 0) {
      toast.showWarning(
        t('Partial delete', 'పాక్షిక తొలగింపు'),
        t(`${failed} item(s) could not be deleted.`, `${failed} అంశాలు తొలగించలేకపోయాము.`)
      );
    }
  };

  // Parse a record/document date string to a timestamp (supports ISO and DD-MM-YYYY / DD/MM/YYYY)
  const parseItemDate = useCallback((value?: string | null): number => parseRecordsHubDate(value), []);

  // Available years (calendar + financial year) from documents and records
  const availableYears = useMemo(() => {
    const years = new Set<string>();
    documents.forEach((d) => {
      const ts = parseItemDate(d.document_date) || parseItemDate(d.created_at);
      if (ts) {
        years.add(String(new Date(ts).getFullYear()));
        const fy = financialYearLabelFromTime(ts);
        if (fy) years.add(fy);
      }
    });
    allRecords.forEach((r) => {
      const ts = parseItemDate(r.recordDate);
      if (ts) {
        years.add(String(new Date(ts).getFullYear()));
        const fy = financialYearLabelFromTime(ts);
        if (fy) years.add(fy);
      }
    });
    if (years.size === 0) years.add(new Date().getFullYear().toString());
    return Array.from(years).sort(yearOptionSort);
  }, [documents, allRecords, parseItemDate]);

  // Districts/mandals actually present in the loaded documents & records —
  // the admin filter dropdowns only offer locations that have data. Mandal
  // options are scoped to the selected district when one is chosen.
  // Effective location filter values enforcing designation boundaries
  const effectiveDistrictFilter = accessPolicy.districtDisabled
    ? (accessPolicy.assignedDistrict || 'all')
    : districtFilter;
  const effectiveDivisionFilter = accessPolicy.divisionDisabled
    ? 'all'
    : divisionFilter;
  const effectiveMandalFilter = accessPolicy.mandalDisabled
    ? (accessPolicy.assignedMandal || 'all')
    : mandalFilter;

  const { availableDistricts, divisionOptions, availableMandals } = useMemo(() => {
    if (!accessPolicy.canViewOfficerData) {
      return { availableDistricts: [], divisionOptions: [], availableMandals: [] };
    }

    const districtOptions = new Map<string, string>();
    const allDivisions = new Map<string, string>();
    const allMandals = new Map<string, string>();
    const divisionsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDistrict = new Map<string, Map<string, string>>();
    const mandalsByDivision = new Map<string, Map<string, string>>();
    const mandalsByDistrictDivision = new Map<string, Map<string, string>>();

    const addNested = (outer: Map<string, Map<string, string>>, outerKey: string, itemKey: string, label: string) => {
      if (!outerKey || !itemKey || !label) return;
      if (!outer.has(outerKey)) outer.set(outerKey, new Map());
      outer.get(outerKey)!.set(itemKey, label);
    };

    const ingest = (meta: unknown, location?: string | null) => {
      const { districts, mandals } = getLocationCandidates(meta, location);
      const explicitDivs = collectLocationValues(meta, /^(?:manual)?division$/i).filter(isValidLocationValue);

      const knownDistricts = districts
        .filter((d) => isKnownDistrictName(d))
        .map((d) => normalizeDistrictName(d));

      knownDistricts.forEach((canon) => {
        districtOptions.set(squashLocationKey(canon), canon);
      });

      const knownMandals = mandals
        .map((m) => ({ k: normalizeMandalKey(m), label: MANDAL_DISPLAY_NAMES.get(normalizeMandalKey(m)) ?? m.trim() }))
        .filter((entry) => KNOWN_MANDAL_KEYS.has(entry.k));

      // Infer district if record only mentions a known mandal
      const resolvedDistrict =
        knownDistricts[0] ||
        (knownMandals[0] ? normalizeDistrictName(resolveDistrictForMandal(knownMandals[0].label)) : '');
      const dKey = resolvedDistrict ? squashLocationKey(resolvedDistrict) : '';
      if (resolvedDistrict && dKey) {
        districtOptions.set(dKey, resolvedDistrict);
      }

      const resolvedDiv =
        explicitDivs[0]?.trim() ||
        (knownMandals[0] ? resolveDivisionForMandal(resolvedDistrict, knownMandals[0].label) : '');
      const divKey = resolvedDiv ? squashLocationKey(resolvedDiv) : '';
      if (resolvedDiv && divKey) {
        allDivisions.set(divKey, resolvedDiv);
        if (dKey) addNested(divisionsByDistrict, dKey, divKey, resolvedDiv);
      }

      knownMandals.forEach(({ k, label }) => {
        allMandals.set(k, label);
        const entryDistrict = dKey || squashLocationKey(normalizeDistrictName(resolveDistrictForMandal(label)));
        if (entryDistrict) {
          addNested(mandalsByDistrict, entryDistrict, k, label);
        }
        const entryDiv = resolvedDiv || resolveDivisionForMandal(resolvedDistrict, label);
        const entryDivKey = entryDiv ? squashLocationKey(entryDiv) : '';
        if (entryDiv && entryDivKey) {
          allDivisions.set(entryDivKey, entryDiv);
          if (entryDistrict) addNested(divisionsByDistrict, entryDistrict, entryDivKey, entryDiv);
          addNested(mandalsByDivision, entryDivKey, k, label);
          if (entryDistrict) addNested(mandalsByDistrictDivision, `${entryDistrict}::${entryDivKey}`, k, label);
        }
      });
    };

    documents.forEach((d) => ingest(d.metadata_json, null));
    allRecords.forEach((r) => ingest(r.details, r.location));

    const byName = (a: string, b: string) => a.localeCompare(b);
    const sortedValues = (m?: Map<string, string>) => (m ? Array.from(m.values()).sort(byName) : []);

    let resolvedDistricts: string[];
    if (accessPolicy.districtDisabled) {
      const assigned = accessPolicy.assignedDistrict
        ? normalizeDistrictName(accessPolicy.assignedDistrict)
        : '';
      resolvedDistricts = assigned ? [assigned] : [];
    } else {
      resolvedDistricts = sortedValues(districtOptions);
    }

    let resolvedDivisions: string[];
    if (accessPolicy.divisionDisabled) {
      resolvedDivisions = accessPolicy.assignedDivision ? [accessPolicy.assignedDivision] : [];
    } else if (effectiveDistrictFilter !== 'all') {
      resolvedDivisions = sortedValues(divisionsByDistrict.get(squashLocationKey(normalizeDistrictName(effectiveDistrictFilter))));
    } else {
      resolvedDivisions = sortedValues(allDivisions);
    }

    let resolvedMandals: string[];
    if (accessPolicy.mandalDisabled) {
      resolvedMandals = accessPolicy.assignedMandal ? [accessPolicy.assignedMandal] : [];
    } else if (effectiveDivisionFilter !== 'all') {
      const eDivKey = squashLocationKey(effectiveDivisionFilter);
      const map =
        effectiveDistrictFilter !== 'all'
          ? mandalsByDistrictDivision.get(`${squashLocationKey(normalizeDistrictName(effectiveDistrictFilter))}::${eDivKey}`)
          : mandalsByDivision.get(eDivKey);
      resolvedMandals = sortedValues(map);
    } else if (effectiveDistrictFilter !== 'all') {
      resolvedMandals = sortedValues(mandalsByDistrict.get(squashLocationKey(normalizeDistrictName(effectiveDistrictFilter))));
    } else {
      resolvedMandals = sortedValues(allMandals);
    }

    return {
      availableDistricts: resolvedDistricts,
      divisionOptions: resolvedDivisions,
      availableMandals: resolvedMandals,
    };
  }, [
    accessPolicy.assignedDistrict,
    accessPolicy.assignedDivision,
    accessPolicy.assignedMandal,
    accessPolicy.canViewOfficerData,
    accessPolicy.districtDisabled,
    accessPolicy.divisionDisabled,
    accessPolicy.mandalDisabled,
    allRecords,
    documents,
    effectiveDistrictFilter,
    effectiveDivisionFilter,
  ]);

  // Filtered Documents
  const filteredDocuments = useMemo(() => {
    if (!accessPolicy.canViewOfficerData) return [];
    return documents.filter((doc) => {
      if (syncFilter === 'cloud' && doc.upload_status !== 'saved_to_cloud') return false;
      if (syncFilter === 'pending' && doc.upload_status === 'saved_to_cloud') return false;
      if (categoryFilter !== 'all' && getDocumentSavedCategory(doc) !== categoryFilter) return false;

      // Commodity filter (sample documents only)
      if (commodityFilter !== 'all') {
        if (doc.document_category !== 'sample') return false;
        if (getDocumentCommodity(doc) !== commodityFilter) return false;
      }

      // Designation & District/Division/Mandal filter
      if (!matchesLocationFilters(doc.metadata_json, null, effectiveDistrictFilter, effectiveMandalFilter)) {
        return false;
      }
      if (
        effectiveDivisionFilter !== 'all' &&
        effectiveMandalFilter === 'all' &&
        !matchesDivisionFilter(doc.metadata_json, null, effectiveDivisionFilter, effectiveDistrictFilter)
      ) {
        return false;
      }

      // Year / Month / Quick-date filters — parse document_date (ISO or
      // DD-MM-YYYY) the same way record dates are parsed.
      const docTime = parseItemDate(doc.document_date) || parseItemDate(doc.created_at);
      if (yearFilter !== 'all') {
        if (!docTime) return false;
        const docYear = String(new Date(docTime).getFullYear());
        const docFy = financialYearLabelFromTime(docTime);
        const matches = yearFilter.includes('-') ? docFy === yearFilter : docYear === yearFilter;
        if (!matches) return false;
      }
      if (monthFilter !== 'all') {
        if (!docTime || (new Date(docTime).getMonth() + 1).toString().padStart(2, '0') !== monthFilter) return false;
      }
      if (!matchesQuickDateFilter(docTime, dateFilter)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const nameMatch = doc.document_name.toLowerCase().includes(q);
        const origMatch = doc.original_filename?.toLowerCase().includes(q);
        const numMatch = doc.document_number ? doc.document_number.toLowerCase().includes(q) : false;
        const modMatch = (doc.source_module || '').toLowerCase().includes(q);
        // Search metadata too: product/crop names, firm/dealer, sample codes, badges
        const metaMatch = JSON.stringify(doc.metadata_json || {}).toLowerCase().includes(q);
        return Boolean(nameMatch || origMatch || numMatch || modMatch || metaMatch);
      }

      return true;
    });
  }, [
    accessPolicy.canViewOfficerData,
    documents,
    syncFilter,
    categoryFilter,
    commodityFilter,
    effectiveDistrictFilter,
    effectiveDivisionFilter,
    effectiveMandalFilter,
    yearFilter,
    monthFilter,
    dateFilter,
    searchQuery,
    parseItemDate,
  ]);

  // Filtered Form Records
  const filteredRecords = useMemo(() => {
    if (!accessPolicy.canViewOfficerData) return [];
    return allRecords.filter((rec) => {
      if (categoryFilter !== 'all' && getRecordSavedCategory(rec) !== categoryFilter) return false;
      if (commodityFilter !== 'all' && rec.commodity !== commodityFilter) return false;

      // Designation & District/Division/Mandal filter
      if (!matchesLocationFilters(rec.details, rec.location, effectiveDistrictFilter, effectiveMandalFilter)) {
        return false;
      }
      if (
        effectiveDivisionFilter !== 'all' &&
        effectiveMandalFilter === 'all' &&
        !matchesDivisionFilter(rec.details, rec.location, effectiveDivisionFilter, effectiveDistrictFilter)
      ) {
        return false;
      }

      // Year / Month / Quick-date filters (recordDate may be ISO or DD-MM-YYYY).
      // Records without a parseable date are excluded while a date filter is active.
      const recTime = parseItemDate(rec.recordDate);
      if (yearFilter !== 'all') {
        if (!recTime) return false;
        const recYear = new Date(recTime).getFullYear().toString();
        const recFy = financialYearLabelFromTime(recTime);
        const matches = yearFilter.includes('-') ? recFy === yearFilter : recYear === yearFilter;
        if (!matches) return false;
      }
      if (monthFilter !== 'all') {
        if (!recTime || (new Date(recTime).getMonth() + 1).toString().padStart(2, '0') !== monthFilter) return false;
      }
      if (!matchesQuickDateFilter(recTime, dateFilter)) return false;

      if (searchQuery.trim()) {
        const query = searchQuery.trim().toLowerCase();
        const matchesRef = (rec.referenceNumber || '').toLowerCase().includes(query);
        const matchesEntity = (rec.entityName || '').toLowerCase().includes(query);
        const matchesTitle = (rec.title || '').toLowerCase().includes(query);
        const matchesLoc = (rec.location || '').toLowerCase().includes(query);
        // Search record details too: product/crop names, firm, batch, sample code
        const detailsMatch = JSON.stringify(rec.details || {}).toLowerCase().includes(query);
        return matchesRef || matchesEntity || matchesTitle || matchesLoc || detailsMatch;
      }
      return true;
    });
  }, [
    accessPolicy.canViewOfficerData,
    allRecords,
    categoryFilter,
    commodityFilter,
    effectiveDistrictFilter,
    effectiveDivisionFilter,
    effectiveMandalFilter,
    yearFilter,
    monthFilter,
    dateFilter,
    searchQuery,
    parseItemDate,
  ]);

  const hasActiveUserFilters = Boolean(
    searchQuery.trim() ||
      syncFilter !== 'all' ||
      categoryFilter !== 'all' ||
      commodityFilter !== 'all' ||
      yearFilter !== 'all' ||
      monthFilter !== 'all' ||
      dateFilter !== 'all' ||
      (!accessPolicy.districtDisabled && districtFilter !== 'all') ||
      (!accessPolicy.divisionDisabled && divisionFilter !== 'all') ||
      (!accessPolicy.mandalDisabled && mandalFilter !== 'all')
  );

  // Live filtered data card statistics so KPI cards react to all location/date/category filters
  const displayedStorageStats = useMemo<StorageOverviewStats>(() => {
    if (!accessPolicy.canViewOfficerData) {
      return computeStorageOverviewFromDocuments([]);
    }
    if (documents.length === 0 && !hasActiveUserFilters) {
      return storageStats;
    }
    return computeStorageOverviewFromDocuments(filteredDocuments);
  }, [accessPolicy.canViewOfficerData, documents.length, filteredDocuments, hasActiveUserFilters, storageStats]);

  const filteredPendingSyncCount = useMemo(
    () => filteredRecords.filter((r) => !r.synced).length,
    [filteredRecords]
  );
  const filteredCloudRecordCount = useMemo(
    () => filteredRecords.filter((r) => r.synced).length,
    [filteredRecords]
  );

  // Merged view: documents + records interleaved, newest first
  const mergedItems = useMemo(() => {
    const docs = filteredDocuments.map((doc) => ({
      kind: 'document' as const,
      id: `doc-${doc.id}`,
      time: parseItemDate(doc.document_date) || new Date(doc.created_at).getTime() || 0,
      doc,
    }));
    const recs = filteredRecords.map((record) => ({
      kind: 'record' as const,
      id: `rec-${record.id}`,
      time: parseItemDate(record.recordDate) || new Date(record.createdAt).getTime() || 0,
      record,
    }));
    
    return [...docs, ...recs].sort((a, b) => b.time - a.time);
  }, [filteredDocuments, filteredRecords, parseItemDate]);

  // Items visible under the active tab
  const visibleItems = useMemo(() => {
    if (activeTab === 'documents') return mergedItems.filter((i) => i.kind === 'document');
    return mergedItems.filter((i) => i.kind === 'record');
  }, [mergedItems, activeTab]);

  useEffect(() => {
    setPage(1);
  }, [
    searchQuery,
    syncFilter,
    districtFilter,
    divisionFilter,
    mandalFilter,
    categoryFilter,
    commodityFilter,
    yearFilter,
    monthFilter,
    dateFilter,
  ]);

  const totalPages = Math.max(1, Math.ceil(visibleItems.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedVisibleItems = useMemo(
    () => visibleItems.slice((safePage - 1) * pageSize, safePage * pageSize),
    [visibleItems, safePage, pageSize]
  );

  // Export Report to Excel or PDF
  const handleExport = async (type: 'excel' | 'pdf') => {
    try {
      setExportingType(type);
      const options: ReportExportOptions = {
        activeTab: activeTab === 'records' ? 'forms' : activeTab,
        categoryFilter,
        commodityFilter,
        searchQuery,
        officerName: officerProfile?.full_name || user?.email || 'Agricultural Officer',
        designation: officerProfile?.designation || 'Agricultural Officer',
        qualification: officerProfile?.qualification,
        location: officerProfile?.mandal || officerProfile?.district || 'Telangana',
        district: officerProfile?.district,
      };

      const rows = OfficerReportExportService.extractRows(
        filteredDocuments,
        filteredRecords,
        options
      );

      if (rows.length === 0) {
        toast.showWarning(t('Nothing to export', 'ఎగుమతి చేయడానికి రికార్డులు లేవు'), t('No records match the current filters.', 'ప్రస్తుత ఫిల్టర్లకు సరిపోలే రికార్డులు లేవు.'));
        return;
      }

      if (type === 'excel') {
        await OfficerReportExportService.exportToExcel(rows, options);
      } else {
        await OfficerReportExportService.exportToPdf(rows, options);
      }
    } catch (err) {
      console.error('Failed to export report:', err);
      toast.showError(t('Export failed', 'ఎగుమతి విఫలమైంది'), t('Failed to export report. Please try again.', 'నివేదిక ఎగుమతి విఫలమైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.'));
    } finally {
      setExportingType(null);
    }
  };

  // Format File Size
  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  };

  // Render Status Badge
  const renderUploadStatusBadge = (status: UploadStatus) => {
    switch (status) {
      case 'saved_to_cloud':
        return (
          <span
            title={t('Saved to Cloud', 'క్లౌడ్ లో భద్రపరిచినవి')}
            className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40"
          >
            <span className="relative inline-flex">
              <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
              <Check className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full bg-emerald-600 text-white dark:bg-emerald-400" strokeWidth={3.5} />
            </span>
          </span>
        );
      case 'uploading':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Uploading</span>
          </span>
        );
      case 'compressing':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Compressing</span>
          </span>
        );
      case 'pending_retry':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 dark:bg-orange-950/40 dark:text-orange-300 border border-orange-200">
            <RefreshCw className="h-3 w-3" />
            <span>Pending Retry</span>
          </span>
        );
      case 'upload_failed':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200">
            <AlertTriangle className="h-3 w-3" />
            <span>Upload Failed</span>
          </span>
        );
      case 'local_only':
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
            <CheckCircle2 className="h-3 w-3 text-slate-500" />
            <span>{t('Local Draft', 'స్థానిక డ్రాఫ్ట్')}</span>
          </span>
        );
      case 'generated':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <FileText className="h-3 w-3" />
            <span>Generated</span>
          </span>
        );
    }
  };

  // Admin-only selection checkbox rendered on each list/grid item
  const renderSelectCheckbox = (id: string, label: string) =>
    isAdminUser ? (
      <input
        type="checkbox"
        checked={selectedItemIds.has(id)}
        onChange={() => toggleSelectItem(id)}
        aria-label={label}
        title={label}
        className="h-4 w-4 shrink-0 cursor-pointer accent-emerald-600"
      />
    ) : null;

  if (accessPolicy.isAeo) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-center dark:border-amber-900/50 dark:bg-amber-950/30">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300">
          <Archive className="h-6 w-6" />
        </div>
        <h3 className="text-base font-bold text-slate-900 dark:text-white">
          {t('Officer Data Access Restricted', 'అధికారుల డేటా యాక్సెస్ పరిమితం చేయబడింది')}
        </h3>
        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
          {t(
            'AEO accounts cannot access QC Dashboard records, officer dropdowns, or departmental downloads.',
            'AEO ఖాతాలకు క్యూసీ డ్యాష్‌బోర్డ్ రికార్డులు, ఫిల్టర్లు మరియు డౌన్‌లోడ్‌లకు యాక్సెస్ లేదు.'
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header and Officer Jurisdiction Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-600 via-gold-400 to-emerald-600" />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700 text-gold-300 shadow-xs ring-1 ring-emerald-800">
                <Archive className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {t('Downloads', 'డౌన్‌లోడ్‌లు')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t('Archived documents and downloads for agricultural officers.', 'అధికారుల భద్రపరచిన పత్రాలు & డౌన్‌లోడ్‌లు.')}
                </p>
              </div>
            </div>

                      </div>

          <div className="flex flex-wrap items-center gap-2">

            {storageStats.pendingUploads + storageStats.failedUploads > 0 && (
              <button
                type="button"
                onClick={() => void handleRetryFailedUploads()}
                disabled={retryingQueue}
                className="inline-flex items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs font-bold text-orange-800 transition hover:bg-orange-100 disabled:opacity-50 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300"
              >
                <RefreshCw className={`h-4 w-4 ${retryingQueue ? 'animate-spin' : ''}`} />
                <span>{retryingQueue ? t('Retrying...', 'రీట్రై అవుతోంది...') : `${t('Retry', 'రీట్రై')} (${storageStats.pendingUploads})`}</span>
              </button>
            )}

            {accessPolicy.canAccessCommandCenter && (
              <Link
                to="/officer-toolkit/supervisor-dashboard"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <ExternalLink className="h-4 w-4" />
                <span>{t('QC Dashboard', 'క్యూసీ డ్యాష్‌బోర్డ్')}</span>
              </Link>
            )}

            <button
              type="button"
              onClick={() => void loadAllData(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{refreshing ? t('Refreshing...', 'రిఫ్రెష్ అవుతోంది...') : t('Refresh', 'రిఫ్రెష్')}</span>
            </button>
          </div>
        </div>

        {/* Comprehensive Storage Overview — Structured KPI Cards & File Pipeline Status */}
        <div className="mt-5 space-y-3">
          {/* Primary 3-card metric row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-emerald-600 to-teal-600" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t('Total Documents', 'మొత్తం పత్రాలు')}</span>
                <span className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  <FileText className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight text-slate-950 dark:text-white">{displayedStorageStats.totalDocuments}</div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{t('Archived officer files', 'భద్రపరిచిన రికార్డులు')}</p>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-emerald-200/80 bg-emerald-50/30 p-3.5 shadow-2xs dark:border-emerald-900/60 dark:bg-emerald-950/20">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-emerald-600" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">{t('Saved to Cloud', 'క్లౌడ్ లో భద్రపరిచినవి')}</span>
                <span className="rounded-lg bg-emerald-100 p-1.5 text-emerald-800 dark:bg-emerald-900/80 dark:text-emerald-200">
                  <Cloud className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight text-emerald-700 dark:text-emerald-300">{displayedStorageStats.successfullyUploaded}</div>
              <p className="mt-0.5 text-[11px] text-emerald-700/80 dark:text-emerald-400">{t('Synced to cloud storage', 'క్లౌడ్ నిల్వకు సమించబడింది')}</p>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900">
              <div className="pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-sky-600 to-blue-600" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{t('Total Storage Used', 'మొత్తం నిల్వ')}</span>
                <span className="rounded-lg bg-sky-50 p-1.5 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                  <Archive className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-2 text-2xl font-black tracking-tight text-slate-950 dark:text-white">
                {formatBytes(displayedStorageStats.totalStoredBytes || displayedStorageStats.totalStorageBytes)}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {t('Compressed cloud footprint', 'కంప్రెస్డ్ నిల్వ')}
              </p>
              {displayedStorageStats.storageSavedBytes > 0 && (
                <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  {t(
                    `${formatBytes(displayedStorageStats.storageSavedBytes)} saved (${displayedStorageStats.compressionPercentage}%)`,
                    `${formatBytes(displayedStorageStats.storageSavedBytes)} ఆదా (${displayedStorageStats.compressionPercentage}%)`
                  )}
                </p>
              )}
            </div>
          </div>

          {/* Secondary metric row */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className={`rounded-xl border p-2.5 text-center ${
              displayedStorageStats.pendingUploads > 0
                ? 'border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200/80 bg-slate-50/60 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40'
            }`}>
              <div className="text-xs font-semibold">{t('Pending Uploads', 'పెండింగ్ అప్‌లోడ్లు')}</div>
              <div className="mt-1 text-base font-black">{displayedStorageStats.pendingUploads}</div>
            </div>

            <div className={`rounded-xl border p-2.5 text-center ${
              displayedStorageStats.failedUploads > 0
                ? 'border-rose-200 bg-rose-50/70 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                : 'border-slate-200/80 bg-slate-50/60 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40'
            }`}>
              <div className="text-xs font-semibold">{t('Failed Uploads', 'విఫలమైన అప్‌లోడ్లు')}</div>
              <div className="mt-1 text-base font-black">{displayedStorageStats.failedUploads}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Documents View (Records are managed in Officer Command Center) */}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
        <div className="relative w-full md:w-1/2 lg:w-2/5">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('Search name, firm or product...', 'పేరు, డీలర్ లేదా ఉత్పత్తి వెతకండి...')}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-3 pl-11 pr-4 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-100 dark:border-slate-700 dark:bg-slate-800/60 dark:text-white dark:focus:ring-emerald-900/40"
          />
        </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const activeCount = [
              syncFilter !== 'all',
              !accessPolicy.districtDisabled && districtFilter !== 'all',
              !accessPolicy.divisionDisabled && divisionFilter !== 'all',
              !accessPolicy.mandalDisabled && mandalFilter !== 'all',
              categoryFilter !== 'all',
              commodityFilter !== 'all',
              yearFilter !== 'all',
              monthFilter !== 'all',
              dateFilter !== 'all',
            ].filter(Boolean).length;
            return (
              <div className="flex items-center gap-1.5 text-xs font-black text-slate-700 dark:text-slate-200 mr-1">
                <MapPin className="h-4 w-4 text-emerald-600" />
                <span>{t('Filters', 'ఫిల్టర్లు')}</span>
                {activeCount > 0 && (
                  <span className="rounded-full bg-emerald-700 px-1.5 py-0.5 text-[10px] font-black text-white">
                    {activeCount}
                  </span>
                )}
              </div>
            );
          })()}

          {/* Sync status pills — documents only; records auto-sync to cloud */}
          {activeTab === 'documents' && (
          <div className="inline-flex rounded-full bg-slate-100 p-1 dark:bg-slate-800">
            {(['all', 'cloud', 'pending'] as const).map((key) => {
              const active = syncFilter === key;
              const label = key === 'all' ? t('All', 'అన్నీ') : key === 'cloud' ? t('Cloud Saved', 'క్లౌడ్ లో భద్రపరిచినవి') : t('Pending', 'పెండింగ్');
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSyncFilter(key)}
                  className={`rounded-full px-3 py-1.5 text-[11px] font-black transition ${active ? 'bg-white text-emerald-700 shadow-sm dark:bg-slate-900 dark:text-emerald-300' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          )}

          {/* Designation-scoped district/division/mandal filters (hidden for AEO) */}
          {accessPolicy.canViewOfficerData && (
            <>
              <select
                value={effectiveDistrictFilter}
                disabled={accessPolicy.districtDisabled}
                aria-label={t('Filter by District', 'జిల్లా ద్వారా ఫిల్టర్')}
                onChange={(e) => {
                  if (accessPolicy.districtDisabled) return;
                  setDistrictFilter(e.target.value);
                  setDivisionFilter('all');
                  setMandalFilter('all');
                }}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition disabled:cursor-not-allowed disabled:opacity-75 ${
                  effectiveDistrictFilter !== 'all'
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {!accessPolicy.districtDisabled && (
                  <option value="all">{t('All Districts', 'అన్ని జిల్లాలు')}</option>
                )}
                {accessPolicy.districtDisabled && availableDistricts.length === 0 && (
                  <option value="all">{t('Assigned District', 'కేటాయించిన జిల్లా')}</option>
                )}
                {availableDistricts.map((district) => (
                  <option key={district} value={district}>{district}</option>
                ))}
              </select>

              <select
                value={accessPolicy.divisionDisabled ? (accessPolicy.assignedDivision || 'all') : divisionFilter}
                disabled={accessPolicy.divisionDisabled}
                aria-label={t('Filter by Division', 'డివిజన్ ద్వారా ఫిల్టర్')}
                onChange={(e) => {
                  if (accessPolicy.divisionDisabled) return;
                  setDivisionFilter(e.target.value);
                  setMandalFilter('all');
                }}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition disabled:cursor-not-allowed disabled:opacity-75 ${
                  (accessPolicy.divisionDisabled ? Boolean(accessPolicy.assignedDivision) : divisionFilter !== 'all')
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {!accessPolicy.divisionDisabled ? (
                  <option value="all">{t('All Divisions', 'అన్ని డివిజన్లు')}</option>
                ) : (
                  !accessPolicy.assignedDivision && (
                    <option value="all">{t('All Divisions (District-wide)', 'అన్ని డివిజన్లు (జిల్లా వ్యాప్తంగా)')}</option>
                  )
                )}
                {divisionOptions.map((div) => (
                  <option key={div} value={div}>{div}</option>
                ))}
              </select>

              <select
                value={effectiveMandalFilter}
                disabled={accessPolicy.mandalDisabled}
                aria-label={t('Filter by Mandal', 'మండలం ద్వారా ఫిల్టర్')}
                onChange={(e) => {
                  if (accessPolicy.mandalDisabled) return;
                  setMandalFilter(e.target.value);
                }}
                className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition disabled:cursor-not-allowed disabled:opacity-75 ${
                  effectiveMandalFilter !== 'all'
                    ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                    : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
                }`}
              >
                {!accessPolicy.mandalDisabled && (
                  <option value="all">{t('All Mandals', 'అన్ని మండలం')}</option>
                )}
                {accessPolicy.mandalDisabled && availableMandals.length === 0 && (
                  <option value="all">{t('Assigned Mandal', 'కేటాయించిన మండలం')}</option>
                )}
                {availableMandals.map((mandal) => (
                  <option key={mandal} value={mandal}>{mandal}</option>
                ))}
              </select>
            </>
          )}

          {/* Category Filter */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as SavedRecordsCategoryFilter)}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition ${
              categoryFilter !== 'all'
                ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <option value="all">{t('All Categories', 'అన్ని విభాగాలు')}</option>
            <option value="stop_sales">{t('Stop Sales', 'స్టాప్ సేల్‌లు')}</option>
            <option value="seizures">{t('Seizures', 'జబ్తులు')}</option>
            <option value="scn_memos">{t('SCN/Memos', 'SCN/మెమోలు')}</option>
            <option value="inspection">{t('Inspections', 'తనిఖీలు')}</option>
            <option value="sample">{t('Samples', 'నమూనాలు')}</option>
            <option value="tour_diary">{t('Tour Diaries', 'పర్యటన డైరీలు')}</option>
          </select>

          {/* Commodity filter — applies to sample documents and all form records */}
          <select
            value={commodityFilter}
            onChange={(e) => setCommodityFilter(e.target.value as typeof commodityFilter)}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition ${
              commodityFilter !== 'all'
                ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <option value="all">{t('All Commodities', 'అన్ని వస్తువులు')}</option>
            <option value="fertilizer">{t('Fertilizer', 'ఎరువు')}</option>
            <option value="pesticide">{t('Pesticide', 'పురుగుమందు')}</option>
            <option value="seed">{t('Seed', 'విత్తనం')}</option>
          </select>

          {enforcementTrackerHref && (
            <Link
              to={enforcementTrackerHref}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/40"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>{t('Open Tracker', 'ట్రాకర్ తెరవండి')}</span>
            </Link>
          )}

          {/* Year Filter */}
          {availableYears.length > 0 && (
            <select
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition ${
                yearFilter !== 'all'
                  ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <option value="all">{t('All Years', 'అన్ని సంవత్సరాలు')}</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr.includes('-') ? `FY ${yr}` : yr}
                </option>
              ))}
            </select>
          )}

          {/* Month Filter */}
          {(
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition ${
                monthFilter !== 'all'
                  ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                  : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
              }`}
            >
              <option value="all">{t('All Months', 'అన్ని నెలలు')}</option>
              <option value="01">01 - {t('Jan', 'జన')}</option>
              <option value="02">02 - {t('Feb', 'ఫిబ్ర')}</option>
              <option value="03">03 - {t('Mar', 'మార్చి')}</option>
              <option value="04">04 - {t('Apr', 'ఏప్రి')}</option>
              <option value="05">05 - {t('May', 'మే')}</option>
              <option value="06">06 - {t('Jun', 'జూన్')}</option>
              <option value="07">07 - {t('Jul', 'జూలై')}</option>
              <option value="08">08 - {t('Aug', 'ఆగ')}</option>
              <option value="09">09 - {t('Sep', 'సెప్టెం')}</option>
              <option value="10">10 - {t('Oct', 'అక్టో')}</option>
              <option value="11">11 - {t('Nov', 'నవం')}</option>
              <option value="12">12 - {t('Dec', 'డిసెం')}</option>
            </select>
          )}

          {/* Quick Date Filter — applies to both files and records */}
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
            className={`rounded-full border px-3 py-1.5 text-[11px] font-black outline-none transition ${
              dateFilter !== 'all'
                ? 'border-emerald-500 bg-emerald-50/80 text-emerald-900 ring-1 ring-emerald-500/30 dark:border-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-200'
                : 'border-slate-200 bg-white text-slate-700 focus:border-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200'
            }`}
          >
            <option value="all">{t('All Quick Dates', 'అన్ని తేదీలు')}</option>
            <option value="today">{t('Today', 'ఈ రోజు')}</option>
            <option value="7days">{t('Last 7 Days', 'గత 7 రోజులు')}</option>
            <option value="30days">{t('Last 30 Days', 'గత 30 రోజులు')}</option>
          </select>

          {/* Export Dropdown Button (Tucks Excel & PDF inside) — records tab only */}
          {activeTab === 'records' && (
          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setIsExportMenuOpen((prev) => !prev)}
              disabled={exportingType !== null || visibleItems.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              title={t('Export Register & Reports', 'రిజిస్టర్ & నివేదికలను ఎగుమతి చేయండి')}
              aria-haspopup="true"
              aria-expanded={isExportMenuOpen}
            >
              {exportingType !== null ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Download className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              )}
              <span>{t('Export', 'ఎగుమతి')}</span>
              <ChevronDown
                className={`h-3 w-3 text-slate-400 transition-transform duration-200 ${
                  isExportMenuOpen ? 'rotate-180 text-emerald-600' : ''
                }`}
              />
            </button>

            {isExportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-32 rounded-xl border border-slate-200 bg-white py-1 shadow-lg z-30 dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsExportMenuOpen(false);
                    void handleExport('excel');
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 dark:text-slate-200 dark:hover:bg-emerald-950/40 dark:hover:text-emerald-300 transition"
                >
                  <FileSpreadsheet className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>EXCEL</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsExportMenuOpen(false);
                    void handleExport('pdf');
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-bold text-slate-700 hover:bg-rose-50 hover:text-rose-800 dark:text-slate-200 dark:hover:bg-rose-950/40 dark:hover:text-rose-300 transition border-t border-slate-100 dark:border-slate-700/60"
                >
                  <Printer className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>PDF</span>
                </button>

              </div>
            )}
          </div>
          )}

          {/* Filter reset */}
          <button
            type="button"
            onClick={() => {
              setClearSpinning(true);
              window.setTimeout(() => setClearSpinning(false), 600);
              setSearchQuery('');
              if (!accessPolicy.districtDisabled) setDistrictFilter('all');
              if (!accessPolicy.divisionDisabled) setDivisionFilter('all');
              if (!accessPolicy.mandalDisabled) setMandalFilter('all');
              setSyncFilter('all');
              setCategoryFilter('all');
              setCommodityFilter('all');
              setYearFilter('all');
              setMonthFilter('all');
              setDateFilter('all');
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-xs transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            title={t('Clear all filters', 'అన్ని ఫిల్టర్లను క్లియర్ చేయండి')}
          >
            <RotateCcw className={`h-3.5 w-3.5 ${clearSpinning ? 'reset-ccw-spin' : ''}`} />
            <span>{t('Clear', 'క్లియర్')}</span>
          </button>

          {/* Result count — colored badge */}
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-[11px] font-black text-white shadow-sm dark:bg-emerald-500">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-200" />
            {(activeTab === 'documents' ? filteredDocuments.length : filteredRecords.length)}
            {(activeTab === 'documents' ? filteredDocuments.length : filteredRecords.length) !== (activeTab === 'documents' ? documents.length : allRecords.length) &&
              ` / ${activeTab === 'documents' ? documents.length : allRecords.length}`}
          </span>



          {/* View Mode Toggle — grid default, pinned to the right of the filter row */}
          <div className="ml-auto inline-flex items-center gap-0.5 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                viewMode === 'list'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title={t('List View', 'జాబితా దృశ్యం')}
              aria-label={t('List View', 'జాబితా దృశ్యం')}
            >
              <List className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('List', 'జాబితా')}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-black transition ${
                viewMode === 'grid'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
              title={t('Card Grid View', 'కార్డ్ గ్రిడ్ దృశ్యం')}
              aria-label={t('Card Grid View', 'కార్డ్ గ్రిడ్ దృశ్యం')}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('Grid', 'గ్రిడ్')}</span>
            </button>
          </div>

        </div>
      </div>

      {/* Main Content Area */}
      {loading ? (
        <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 p-10 dark:border-slate-800 dark:bg-slate-900/30">
          <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
          <p className="mt-3 text-xs font-bold text-slate-500 dark:text-slate-400">
            {t('Retrieving officer archives and storage stats...', 'రికార్డులను లోడ్ చేస్తోంది...')}
          </p>
        </div>
      ) : (
        <>
          {/* Sync status center — covers both form-record sync and manual document uploads */}
          {(() => {
            const pendingDocs = displayedStorageStats.pendingUploads + displayedStorageStats.failedUploads;
            const hasPending = filteredPendingSyncCount > 0 || pendingDocs > 0;
            return (
              <div
                className={`mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-4 py-3 ${
                  hasPending
                    ? 'border-amber-200 bg-amber-50/70 dark:border-amber-900/50 dark:bg-amber-950/30'
                    : 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900/50 dark:bg-emerald-950/30'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  {hasPending ? (
                    <CloudOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                  <span className={hasPending ? 'text-amber-800 dark:text-amber-200' : 'text-emerald-800 dark:text-emerald-200'}>
                    {hasPending
                      ? [
                          filteredPendingSyncCount > 0
                            ? t(
                                `${filteredPendingSyncCount} record(s) saved locally — not yet backed up to cloud`,
                                `${filteredPendingSyncCount} రికార్డులు స్థానికంగా ఉన్నాయి — ఇంకా క్లౌడ్‌కు బ్యాకప్ కాలేదు`
                              )
                            : '',
                          pendingDocs > 0
                            ? t(
                                `${pendingDocs} document(s) pending cloud upload — upload manually from Documents tab`,
                                `${pendingDocs} పత్రాలు క్లౌడ్ అప్‌లోడ్ కోసం పెండింగ్ — పత్రాల ట్యాబ్ నుండి మాన్యువల్‌గా అప్‌లోడ్ చేయండి`
                              )
                            : '',
                        ].filter(Boolean).join(' · ')
                      : t('All records and documents are backed up to cloud', 'అన్ని రికార్డులు & పత్రాలు క్లౌడ్‌కు బ్యాకప్ అయ్యాయి')}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    ({filteredCloudRecordCount}/{filteredRecords.length} {t('records', 'రికార్డులు')} · {displayedStorageStats.successfullyUploaded}/{filteredDocuments.length} {t('docs', 'పత్రాలు')} {t('in cloud', 'క్లౌడ్‌లో')})
                  </span>
                </div>
                {pendingSyncCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSyncNow()}
                    disabled={syncingRecords || refreshing}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-emerald-600 disabled:opacity-50"
                  >
                    {syncingRecords ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {syncingRecords ? t('Syncing…', 'సింక్ అవుతోంది…') : t('Sync now', 'ఇప్పుడు సింక్ చేయండి')}
                  </button>
                )}
              </div>
            );
          })()}
          {syncFeedback && (
            <p className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
              {syncFeedback}
            </p>
          )}

          {/* Admin bulk-selection action bar */}
          {isAdminUser && selectedItemIds.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-red-200 bg-red-50/80 px-4 py-3 dark:border-red-900/50 dark:bg-red-950/30">
              <div className="flex items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-red-800 dark:text-red-200">
                  <input
                    type="checkbox"
                    checked={pagedVisibleItems.length > 0 && pagedVisibleItems.every((i) => selectedItemIds.has(i.id))}
                    onChange={toggleSelectAllVisible}
                    className="h-4 w-4 accent-red-600"
                  />
                  {t('Select all visible', 'కనిపించే అన్నీ ఎంచుకోండి')}
                </label>
                <span className="text-xs font-black text-red-800 dark:text-red-200">
                  {selectedItemIds.size} {t('selected', 'ఎంచుకోబడ్డాయి')}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedItemIds(new Set())}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 dark:hover:bg-red-950/40"
                >
                  <X className="h-3.5 w-3.5" />
                  {t('Clear', 'క్లియర్')}
                </button>
                <button
                  type="button"
                  onClick={handleRequestBulkDelete}
                  disabled={bulkDeleting}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-black text-white shadow-sm transition hover:bg-red-700 disabled:opacity-50"
                >
                  {bulkDeleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                  {t(`Delete (${selectedItemIds.size})`, `తొలగించు (${selectedItemIds.size})`)}
                </button>
              </div>
            </div>
          )}

        {visibleItems.length === 0 ? (
          <div className="flex min-h-[250px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
              <Archive className="h-6 w-6" />
            </div>
            <h3 className="mt-3 text-base font-bold text-slate-800 dark:text-slate-100">
              {searchQuery ? t('No matching records found', 'సరిపోలే రికార్డులు కనుగొనబడలేదు') : t('No records saved yet', 'ఇంకా రికార్డులు భద్రపరచబడలేదు')}
            </h3>
            <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
              {t('Statutory orders, notices, inspections, sampling memos, and generated documents created in the toolkit will appear here.', 'టూల్‌కిట్‌లో రూపొందించబడిన ఉత్తర్వులు, తనిఖీలు, మెమోలు & పత్రాలు ఇక్కడ ఆటోమేటిక్‌గా కనిపిస్తాయి.')}
            </p>
          </div>
        ) : viewMode === 'list' ? (
          // Merged List View
          <div className="space-y-2.5">
            {pagedVisibleItems.map((item) => {
              if (item.kind === 'record') {
                const record = item.record;
                const isOrder = record.category === 'order';
                const isInspection = record.category === 'inspection';

                return (
                <div
                  key={item.id}
                  className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700/60 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {renderSelectCheckbox(item.id, t('Select record', 'రికార్డు ఎంచుకోండి'))}
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <ClipboardList className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            isOrder
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                              : isInspection
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}
                        >
                          {record.title}
                        </span>

                        <button
                          type="button"
                          onClick={() => setSelectedRecord(record)}
                          className="font-bold text-left text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400 truncate max-w-md text-sm sm:text-base cursor-pointer"
                          title={record.entityName}
                        >
                          {record.entityName}
                        </button>

                        {record.synced ? (
                          <span
                            title={t('Backed up to cloud', 'క్లౌడ్‌కు బ్యాకప్ చేయబడింది')}
                            className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40"
                          >
                            <span className="relative inline-flex">
                              <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                              <Check className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full bg-emerald-600 text-white dark:bg-emerald-400" strokeWidth={3.5} />
                            </span>
                          </span>
                        ) : (
                          <span
                            title={t('Saved locally on device', 'పరికరంలో స్థానికంగా ఉంది')}
                            className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                          >
                            <Smartphone className="h-3 w-3" />
                            <span>Local</span>
                          </span>
                        )}

                        <RecordProductBadges record={record} />
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {record.referenceNumber && (
                          <div className="flex items-center gap-1">
                            <span className="text-slate-400">{t('Code No:', 'కోడ్ నం:')}</span>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{getRecordCodeNo(record)}</span>
                          </div>
                        )}
                        {getRecordBatchNo(record) && (
                          <div className="flex items-center gap-1">
                            <span className="text-slate-400">{t('Batch/Lot:', 'బ్యాచ్/లాట్:')}</span>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{getRecordBatchNo(record)}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400">{t('Date:', 'తేదీ:')}</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{record.recordDate}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0 border-t border-slate-100 pt-2 sm:border-t-0 sm:pt-0 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setSelectedRecord(record)}
                      className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                      <span>{t('View Details', 'వివరాలు చూడండి')}</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>

                    {(isAdminUser || !record.officerId || record.officerId === user?.id) && (
                      <button
                        type="button"
                        onClick={() => setRecordToDelete(record)}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        title={t('Delete Record', 'రికార్డు తొలగించండి')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                );
              }

              const doc = item.doc;
              const origSize = Number(doc.original_size_bytes ?? doc.original_size) || 0;

              return (
                <div
                  key={doc.id}
                  className="group flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs transition hover:border-emerald-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700/60 lg:flex-row lg:items-center lg:justify-between"
                >
                  {/* Left: Icon + Doc Name + Metadata */}
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    {renderSelectCheckbox(item.id, t('Select document', 'పత్రం ఎంచుకోండి'))}
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <FileText className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handlePreview(doc)}
                          className="font-bold text-left text-slate-900 hover:text-emerald-700 dark:text-white dark:hover:text-emerald-400 truncate max-w-md text-sm sm:text-base cursor-pointer"
                          title={doc.document_name}
                        >
                          {doc.document_name}
                        </button>

                        <span className="inline-flex items-center uppercase rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          {doc.document_category}
                        </span>

                        <SampleDocumentBadges doc={doc} t={t} />

                        {renderUploadStatusBadge(doc.upload_status)}
                      </div>

                      {/* Sub-row details */}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {getDocCodeNo(doc) && (
                          <div className="flex items-center gap-1">
                            <span className="text-slate-400">{t('Code No:', 'కోడ్ నం:')}</span>
                            <span className="font-mono font-bold text-slate-700 dark:text-slate-300">{getDocCodeNo(doc)}</span>
                          </div>
                        )}
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400">{t('Date:', 'తేదీ:')}</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{doc.document_date}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-slate-400">{t('Size:', 'సైజు:')}</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">{formatBytes(origSize)}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex items-center justify-between sm:justify-end gap-1 shrink-0 border-t border-slate-100 pt-2.5 lg:border-t-0 lg:pt-0 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => void handlePreview(doc)}
                      className="rounded-xl bg-emerald-50 p-2 text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                      title={t('Preview Document', 'పత్రం ప్రివ్యూ')}
                      aria-label={t('Preview Document', 'పత్రం ప్రివ్యూ')}
                    >
                      <Eye className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleDownload(doc)}
                      className="rounded-xl bg-slate-100 p-2 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      title={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                      aria-label={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                    >
                      <Download className="h-4 w-4" />
                    </button>

                    {doc.upload_status !== 'saved_to_cloud' && (
                      <button
                        type="button"
                        onClick={() => void handleUploadToCloud(doc)}
                        disabled={uploadingDocId === doc.id}
                        className="rounded-xl bg-sky-50 p-2 text-sky-700 transition hover:bg-sky-100 disabled:opacity-50 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/40"
                        title={t('Upload to Cloud', 'క్లౌడ్‌కు అప్‌లోడ్')}
                        aria-label={t('Upload to Cloud', 'క్లౌడ్‌కు అప్‌లోడ్')}
                      >
                        {uploadingDocId === doc.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                      </button>
                    )}

                    {(isAdminUser || !doc.user_id || doc.user_id === user?.id) && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameDoc(doc);
                            setRenameInput(doc.document_name);
                          }}
                          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={t('Rename Document', 'పేరు మార్చండి')}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setDocToDelete(doc)}
                          className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          title={t('Delete Document', 'తొలగించండి')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {pagedVisibleItems.map((item) => {
              if (item.kind === 'record') {
                const record = item.record;
                const isOrder = record.category === 'order';
                const isInspection = record.category === 'inspection';

                return (
                <div
                  key={item.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700/60"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold ${
                          isOrder
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                            : isInspection
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                        }`}
                      >
                        {record.title}
                      </span>

                      {record.synced ? (
                        <span
                          title={t('Backed up to cloud', 'క్లౌడ్‌కు బ్యాకప్ చేయబడింది')}
                          className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40"
                        >
                          <span className="relative inline-flex">
                            <Cloud className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300" />
                            <Check className="absolute -bottom-1 -right-1 h-2 w-2 rounded-full bg-emerald-600 text-white dark:bg-emerald-400" strokeWidth={3.5} />
                          </span>
                        </span>
                      ) : (
                        <span
                          title={t('Saved locally on device', 'పరికరంలో స్థానికంగా ఉంది')}
                          className="flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <Smartphone className="h-3 w-3" />
                          <span>Local</span>
                        </span>
                      )}
                    </div>

                    <h4 className="mt-2.5 truncate text-sm font-bold text-slate-900 dark:text-white" title={record.entityName}>
                      {record.entityName}
                    </h4>

                    {getRecordProductLabels(record).length > 0 && (
                      <div className="mt-1.5">
                        <RecordProductBadges record={record} />
                      </div>
                    )}

                    <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-400">{t('Code No:', 'కోడ్ నం:')}</span>
                        <span className="font-mono font-bold text-slate-700 dark:text-slate-300 truncate max-w-[140px]" title={getRecordCodeNo(record)}>
                          {getRecordCodeNo(record)}
                        </span>
                      </div>
                      {getRecordBatchNo(record) && (
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-400">{t('Batch/Lot:', 'బ్యాచ్/లాట్:')}</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 truncate max-w-[140px]" title={getRecordBatchNo(record)}>
                            {getRecordBatchNo(record)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-400">{t('Date:', 'తేదీ:')}</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{record.recordDate}</span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      {renderSelectCheckbox(item.id, t('Select record', 'రికార్డు ఎంచుకోండి'))}
                      <button
                        type="button"
                        onClick={() => setSelectedRecord(record)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:text-emerald-800 dark:text-emerald-400"
                      >
                        <span>{t('View Details', 'వివరాలు చూడండి')}</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {(isAdminUser || !record.officerId || record.officerId === user?.id) && (
                      <button
                        type="button"
                        onClick={() => setRecordToDelete(record)}
                        className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                        title={t('Delete Record', 'రికార్డు తొలగించండి')}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
                );
              }

              const doc = item.doc;
              const origSize = Number(doc.original_size_bytes ?? doc.original_size) || 0;

              return (
                <div
                  key={doc.id}
                  className="group relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-slate-900 dark:hover:border-emerald-700/60"
                >
                  <div>
                    {/* Header tags */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center uppercase rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                          {doc.document_category}
                        </span>
                        <SampleDocumentBadges doc={doc} t={t} />
                      </div>

                      {renderUploadStatusBadge(doc.upload_status)}
                    </div>

                    {/* Document title */}
                    <h4 className="mt-2.5 truncate text-sm font-bold text-slate-900 dark:text-white" title={doc.document_name}>
                      {doc.document_name}
                    </h4>

                    {/* Metadata lines */}
                    <div className="mt-2 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                      {getDocCodeNo(doc) && (
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-slate-400">{t('Code No:', 'కోడ్ నం:')}</span>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300 truncate max-w-[140px]" title={getDocCodeNo(doc)}>
                            {getDocCodeNo(doc)}
                          </span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-400">{t('Date:', 'తేదీ:')}</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{doc.document_date}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-slate-400">{t('Size:', 'సైజు:')}</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{formatBytes(origSize)}</span>
                      </div>
                    </div>
                  </div>

                  {/* Document Action Buttons (Preview, Download, Rename, Delete, Details) */}
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center gap-1">
                      {renderSelectCheckbox(item.id, t('Select document', 'పత్రం ఎంచుకోండి'))}
                      <button
                        type="button"
                        onClick={() => void handlePreview(doc)}
                        className="rounded-lg bg-emerald-50 p-1.5 text-emerald-700 transition hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300"
                        title={t('Preview Document', 'పత్రం ప్రివ్యూ')}
                        aria-label={t('Preview Document', 'పత్రం ప్రివ్యూ')}
                      >
                        <Eye className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleDownload(doc)}
                        className="rounded-lg bg-slate-100 p-1.5 text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                        title={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                        aria-label={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                      >
                        <Download className="h-4 w-4" />
                      </button>

                      {doc.upload_status !== 'saved_to_cloud' && (
                        <button
                          type="button"
                          onClick={() => void handleUploadToCloud(doc)}
                          disabled={uploadingDocId === doc.id}
                          className="rounded-lg bg-sky-50 p-1.5 text-sky-700 transition hover:bg-sky-100 disabled:opacity-50 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/40"
                          title={t('Upload to Cloud', 'క్లౌడ్‌కు అప్‌లోడ్')}
                          aria-label={t('Upload to Cloud', 'క్లౌడ్‌కు అప్‌లోడ్')}
                        >
                          {uploadingDocId === doc.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Upload className="h-4 w-4" />
                          )}
                        </button>
                      )}

                      {(isAdminUser || !doc.user_id || doc.user_id === user?.id) && (
                        <button
                          type="button"
                          onClick={() => {
                            setRenameDoc(doc);
                            setRenameInput(doc.document_name);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title={t('Rename Document', 'పేరు మార్చండి')}
                        >
                          <Edit2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {(isAdminUser || !doc.user_id || doc.user_id === user?.id) && (
                        <button
                          type="button"
                          onClick={() => setDocToDelete(doc)}
                          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400"
                          title={t('Delete Document', 'తొలగించండి')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {visibleItems.length > 0 && (
          <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <PaginationBar
              totalItems={visibleItems.length}
              page={safePage}
              pageSize={pageSize}
              pageSizeOptions={[12, 24, 48, 96]}
              onPageChange={setPage}
              onPageSizeChange={(size) => {
                setPageSize(size);
                setPage(1);
              }}
            />
          </div>
        )}
        </>
      )}

      {/* Field Form Record Details Modal */}
      {selectedRecord && (
        <div className="record-print-area fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900">
            {/* Print-only AGRONIX Brand Header */}
            <div className="hidden print:flex items-center justify-between border-b border-slate-300 pb-2 mb-2">
              <div className="flex items-center gap-2">
                <PortalLogo size="sm" />
                <div>
                  <div className="text-sm font-black tracking-tight text-slate-900">AGRONIX</div>
                  <div className="text-[9px] font-semibold text-slate-500">
                    {t('Information Management System', 'సమాచార నిర్వహణ వ్యవస్థ')}
                  </div>
                </div>
              </div>
              <div className="text-right text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                {t('Record Summary', 'రికార్డు సారాంశం')}
              </div>
            </div>

            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-xs ${
                    selectedRecord.category === 'order'
                      ? 'bg-gradient-to-br from-rose-600 to-rose-800'
                      : selectedRecord.category === 'inspection'
                      ? 'bg-gradient-to-br from-blue-600 to-blue-800'
                      : 'bg-gradient-to-br from-amber-600 to-amber-800'
                  }`}
                >
                  {selectedRecord.category === 'order' ? (
                    <AlertTriangle className="h-5 w-5" />
                  ) : selectedRecord.category === 'inspection' ? (
                    <ClipboardList className="h-5 w-5" />
                  ) : (
                    <FileText className="h-5 w-5" />
                  )}
                </span>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {selectedRecord.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      {selectedRecord.entityName}
                    </span>
                    <span>&middot;</span>
                    <span className="font-mono text-xs">
                      {selectedRecord.referenceNumber}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 print:hidden"
                title={t('Close', 'మూసివేయి')}
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="mt-4 space-y-4">
              {/* Badges bar */}
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center uppercase rounded-lg px-2.5 py-1 text-xs font-bold ${
                    selectedRecord.category === 'order'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                      : selectedRecord.category === 'inspection'
                      ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  }`}
                >
                  {t(selectedRecord.category.toUpperCase(), selectedRecord.category.toUpperCase())}
                </span>

                <span className="inline-flex items-center uppercase rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  {selectedRecord.commodity}
                </span>

                {selectedRecord.synced ? (
                  <span
                    title={t('Cloud Synced', 'క్లౌడ్ సమకాలీకరించబడింది')}
                    className="inline-flex items-center rounded-full bg-emerald-50 px-1.5 py-0.5 border border-emerald-200 dark:border-emerald-800 dark:bg-emerald-950/40"
                  >
                    <span className="relative inline-flex">
                      <Cloud className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />
                      <Check className="absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full bg-emerald-600 text-white dark:bg-emerald-400" strokeWidth={3.5} />
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Smartphone className="h-3.5 w-3.5" />
                    <span>{t('Local Device Only', 'స్థానిక పరికరంలో మాత్రమే')}</span>
                  </span>
                )}
              </div>

              {/* Core Information Grid */}
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-4 text-xs">
                <h4 className="font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 pb-1.5 mb-3">
                  {t('Dealer Details', 'డీలర్ వివరాలు')}
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <span className="block font-semibold text-slate-400">{t('Reference / Order Number', 'రిఫరెన్స్ / ఆర్డర్ సంఖ్య')}</span>
                  <span className="text-sm font-bold font-mono text-slate-800 dark:text-slate-200">{selectedRecord.referenceNumber || 'N/A'}</span>
                </div>
                <div>
                  <span className="block font-semibold text-slate-400">{t('Dealer / Firm Name', 'డీలర్ / సంస్థ పేరు')}</span>
                  <span className="text-sm font-bold text-slate-800 dark:text-slate-200">{selectedRecord.entityName || 'N/A'}</span>
                </div>
                {(() => {
                  const addr = findRecordAddress(selectedRecord.details as Record<string, unknown>);
                  if (!addr) return null;
                  return (
                    <div className="sm:col-span-2">
                      <span className="block font-semibold text-slate-400">{t('Dealer Address', 'డీలర్ చిరునామా')}</span>
                      <span className="whitespace-pre-line font-semibold text-slate-800 dark:text-slate-200">{addr}</span>
                    </div>
                  );
                })()}
                {(() => {
                  const licence = findRecordLicence(selectedRecord.details as Record<string, unknown>);
                  if (!licence) return null;
                  const isAuthNo = /authori[sz]ation/i.test(licence.key) || selectedRecord.commodity === 'fertilizer';
                  return (
                    <div>
                      <span className="block font-semibold text-slate-400">
                        {isAuthNo
                          ? t('Authorization Number', 'అధికార పత్ర సంఖ్య')
                          : t('Licence Number', 'లైసెన్స్ నంబర్')}
                      </span>
                      <span className="font-mono text-sm font-bold text-slate-800 dark:text-slate-200">{licence.value}</span>
                    </div>
                  );
                })()}
                <div>
                  <span className="block font-semibold text-slate-400">{t('Record Date', 'తేదీ')}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{selectedRecord.recordDate || 'N/A'}</span>
                </div>
                <div>
                  <span className="block font-semibold text-slate-400">{t('Created At', 'నమోదు సమయం')}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {selectedRecord.createdAt ? new Date(selectedRecord.createdAt).toLocaleString() : 'N/A'}
                  </span>
                </div>
                </div>
              </div>

              {/* Observations / Remarks / Specific Findings */}
              {(() => {
                const d = selectedRecord.details || {};
                const textObservations = (d.observations || d.remarks || d.reason || d.contravention_details || d.irregularities_observed || d.action_taken) as string | undefined;
                if (!textObservations) return null;
                return (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-4 text-xs dark:border-amber-900/40 dark:bg-amber-950/20">
                    <span className="block font-bold text-amber-900 dark:text-amber-200 mb-1">
                      {t('Officer Observations & Grounds', 'కారణాలు & పరిశీలనలు')}
                    </span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {textObservations}
                    </p>
                  </div>
                );
              })()}

              {/* Products / Stock Seized Table */}
              {(() => {
                const d = selectedRecord.details || {};
                const productsList = (Array.isArray(d.products) && d.products.length > 0
                  ? d.products
                  : Array.isArray(d.items) && d.items.length > 0
                  ? d.items
                  : Array.isArray(d.stock_details) && d.stock_details.length > 0
                  ? d.stock_details
                  : null) as Array<Record<string, unknown>> | null;

                if (!productsList || productsList.length === 0) return null;

                return (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                    <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 border-b border-slate-200 dark:border-slate-800">
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {t('Products / Stock Seized / Items List', 'వస్తువులు / నిల్వ వివరాలు')} ({productsList.length})
                      </h4>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-100/60 dark:bg-slate-800/40 text-[11px] font-bold text-slate-500 uppercase">
                          <tr>
                            <th className="px-3 py-2">#</th>
                            <th className="px-3 py-2">{t('Product / Particulars', 'వస్తువు')}</th>
                            <th className="px-3 py-2">{t('Batch / Lot No', 'బ్యాచ్ సంఖ్య')}</th>
                            <th className="px-3 py-2">{t('Manufacturer / Source', 'తయారీదారు')}</th>
                            <th className="px-3 py-2">{t('Quantity', 'పరిమాణం')}</th>
                            <th className="px-3 py-2">{t('Value (₹)', 'విలువ (₹)')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {productsList.map((prod, idx) => (
                            <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                              <td className="px-3 py-2 font-mono text-slate-400">{idx + 1}</td>
                              <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                                {String(prod.name || prod.productName || prod.crop || prod.commodity || prod.particulars || '—')}
                              </td>
                              <td className="px-3 py-2 font-mono text-slate-600 dark:text-slate-400">
                                {String(prod.batchNo || prod.batch_no || prod.lotNo || prod.lot_no || '—')}
                              </td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-400">
                                {String(prod.manufacturer || prod.mfg || prod.source || '—')}
                              </td>
                              <td className="px-3 py-2 font-semibold text-emerald-700 dark:text-emerald-400">
                                {String(prod.quantityMt || prod.quantity || prod.qty || prod.bags || '—')}
                              </td>
                              <td className="px-3 py-2 font-semibold text-slate-800 dark:text-slate-200">
                                {String(prod.value ?? prod.stockValue ?? prod.estimatedValue ?? prod.rate ?? '—')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {(() => {
                      const remarksLines = productsList
                        .flatMap((prod) => String(prod.remarks ?? prod.remark ?? '').split('\n'))
                        .map((line) => line.trim())
                        .filter(Boolean);
                      if (remarksLines.length === 0) return null;
                      return (
                        <div className="border-t border-slate-200 px-4 py-3 text-xs dark:border-slate-800">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {t('Remarks:', 'రిమార్కులు:')}
                          </span>
                          {remarksLines.map((line, i) => (
                            <p key={i} className="mt-1 whitespace-pre-wrap text-slate-600 dark:text-slate-300">
                              {line}
                            </p>
                          ))}
                        </div>
                      );
                    })()}
                  </div>
                );
              })()}

              {/* Grouped Form Field Breakdown */}
              {(() => {
                const d = (selectedRecord.details || {}) as Record<string, unknown>;
                const excludedKeys = new Set([
                  'id', 'products', 'items', 'stock_details', 'savedAt', 'issuedAt', 'createdAt', 'updatedAt',
                  'observations', 'remarks', 'reason', 'contravention_details', 'irregularities_observed',
                  'action_taken', 'entityName', 'referenceNumber', 'recordDate', 'synced',
                  'dealerName', 'firmName', 'partyName',
                  'manualDealerManufacturerImporterName',
                  'nameOfDealer', 'dealerFirmName',
                  'labStatus', 'labReportRef', 'dispatchedAt', 'reportReceivedAt', 'failureFinding',
                  'sampleProducts', 'covering_letter_json', 'payload_json',
                  '__canonical_sha256', 'canonical_sha256', 'canonicalSha256',
                  'issuedPdfSha256', 'issued_pdf_sha256', 'pdfHash', 'pdf_hash',
                  'productName', 'product_name', 'recordType', 'record_type', 'commodity', 'place'
                ]);
                const flattenKeys = new Set(['form', 'data', 'payload']);

                const isSampleRecord = selectedRecord.category === 'sample';
                const isPesticideRecord = selectedRecord.commodity === 'pesticide';
                const isSeedRecord = selectedRecord.commodity === 'seed';
                const isFertilizerRecord = selectedRecord.commodity === 'fertilizer';
                const COMP_FLAG_RE = /^(compositionDisplayFlags|microNutrientCheckboxes|waterSolubleCheckboxes)$/i;
                const COMP_VALUE_RE = /^(composition.+|micro(?:Zn|Cu|S|Mn|Mg|B|Fe|Mo|Cl|Ni|Si|Co|Cd|Zn_EDTA|Fe_EDTA|Mn_EDTA)|waterSoluble(?!TypeGrade|Checkboxes).+)$/i;
                const readRawDetail = (k: string): string => {
                  if (d[k] !== undefined && d[k] !== null && String(d[k]).trim() !== '') return String(d[k]).trim();
                  for (const fk of flattenKeys) {
                    const nested = d[fk];
                    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
                      const nv = (nested as Record<string, unknown>)[k];
                      if (nv !== undefined && nv !== null && String(nv).trim() !== '') return String(nv).trim();
                    }
                  }
                  return '';
                };
                const fertCategory = isFertilizerRecord ? readRawDetail('fertilizerCategory') : '';
                const activeCompFlagsRaw = isFertilizerRecord
                  ? fertCategory === 'Water Soluble Fertilizers'
                    ? readRawDetail('waterSolubleCheckboxes')
                    : fertCategory === 'Micro Nutrient Fertilizers'
                      ? readRawDetail('microNutrientCheckboxes')
                      : readRawDetail('compositionDisplayFlags')
                  : '';
                const activeCompFlags = new Set(
                  activeCompFlagsRaw
                    .split(',')
                    .map((s) => s.trim().toLowerCase())
                    .filter(Boolean)
                );
                const stripNutrientKey = (rawKey: string) =>
                  rawKey
                    .replace(/^composition/i, '')
                    .replace(/^micro/i, '')
                    .replace(/^waterSoluble/i, '')
                    .trim();
                const formatNutrientLabel = (rawKey: string) => {
                  const stripped = stripNutrientKey(rawKey);
                  if (!stripped) return rawKey;
                  const parts = stripped.split('_');
                  if (parts.length === 1) return parts[0];
                  if (parts[1] === 'EDTA') return `${parts[0]}-EDTA`;
                  return `${parts[0]}(${parts.slice(1).join(' ')})`;
                };
                const compositionParts: string[] = [];
                const seenNormalizedKeys = new Set<string>();
                const flatEntriesAll: [string, unknown][] = [];
                const pushEntry = (key: string, val: unknown) => {
                  if (excludedKeys.has(key) || val === '' || val === null || val === undefined) return;
                  if (/manually_?edited$/i.test(key)) return;
                  if (isSampleRecord && /^(memo_?number|memo_?no|memo_?date|dao_?memo_?number|dao_?memo_?date|letter_?number|letter_?no|letter_?date|authority_?type|financial_?year)$/i.test(key)) return;
                  if (isPesticideRecord && /^(cda_?code|sample_?code)$/i.test(key)) return;
                  if (isSeedRecord && (/^(seed_?name|batch_?no|batch_?number|sample_?code|place|place_?of_?collection|collection_?place)$/i.test(key) || /quantity/i.test(key))) return;
                  if (isFertilizerRecord && /^(batch_?no|batch_?number|batch_?details|sample_?code|name_?grade|inspector_?name_?address|forward_?report_?address)$/i.test(key)) return;
                  if (isFertilizerRecord && COMP_FLAG_RE.test(key)) return;
                  if (isFertilizerRecord && (key === 'composition' || COMP_VALUE_RE.test(key))) {
                    const strVal = String(val).trim();
                    if (strVal && strVal !== '0' && strVal !== '0%' && strVal !== 'false') {
                      if (key === 'composition') {
                        compositionParts.push(strVal);
                      } else {
                        const isMicroKey = /^micro/i.test(key);
                        if (fertCategory === 'Micro Nutrient Fertilizers' && !isMicroKey) return;
                        if (fertCategory && fertCategory !== 'Micro Nutrient Fertilizers' && isMicroKey) return;
                        const nutrientId = stripNutrientKey(key).toLowerCase();
                        if (activeCompFlags.size > 0 && !activeCompFlags.has(nutrientId)) return;
                        compositionParts.push(`${formatNutrientLabel(key)}: ${strVal}`);
                      }
                    }
                    return;
                  }
                  if (typeof val === 'object') {
                    // Skip plain objects and arrays of objects (inspection
                    // checklist rows like detentions/defects) — they render as
                    // unreadable JSON. Arrays of primitives are kept.
                    if (!Array.isArray(val)) return;
                    if (val.some((v) => v !== null && typeof v === 'object')) return;
                  }
                  const normKey = key
                    .toLowerCase()
                    .replace(/[^a-z0-9]/g, '')
                    .replace(/number$/, 'no')
                    .replace(/^dateof(.+)$/, '$1date');
                  if (seenNormalizedKeys.has(normKey)) return;
                  seenNormalizedKeys.add(normKey);
                  flatEntriesAll.push([key, val]);
                };
                for (const [key, val] of Object.entries(d)) {
                  if (flattenKeys.has(key) && val && typeof val === 'object' && !Array.isArray(val)) {
                    for (const [nk, nv] of Object.entries(val as Record<string, unknown>)) pushEntry(nk, nv);
                  } else {
                    pushEntry(key, val);
                  }
                }
                if (isFertilizerRecord && compositionParts.length > 0) {
                  const compRank = (part: string) => {
                    if (/^(?:N(?::|\()|NO3|NH4|NH2)/i.test(part)) return 0;
                    if (/^(?:P(?::|\()|P2O5)/i.test(part)) return 1;
                    if (/^(?:K(?::|\()|K2O)/i.test(part)) return 2;
                    return 3;
                  };
                  const orderedComposition = Array.from(new Set(compositionParts))
                    .map((p, i) => ({ p, i }))
                    .sort((a, b) => compRank(a.p) - compRank(b.p) || a.i - b.i)
                    .map((x) => x.p);
                  flatEntriesAll.push(['composition', orderedComposition.join(', ')]);
                }

                // Address fields are shown in the core info card above — keep
                // them out of the grouped sections so no separate card appears.
                // Same for the licence number, which now sits next to the dealer name.
                const shownLicenceKey = findRecordLicence(d)?.key?.toLowerCase() ?? null;
                const isOrderRecord = selectedRecord.category === 'order';
                const isRevocationRecord = isOrderRecord && String(selectedRecord.subType || '').toLowerCase().includes('revoc');
                const shownNoticeKey = isRevocationRecord
                  ? (findRecordNoticeNo(d)?.key?.toLowerCase() ?? null)
                  : null;
                const noticeEntry = shownNoticeKey
                  ? (flatEntriesAll.find(([key]) => key.toLowerCase() === shownNoticeKey) ?? null)
                  : null;
                const ORDER_DATE_KEY_RE = /^(order_?date|notice_?date|revoke_?date|seizure_?date|document_?date|issued_?on|date)$/i;
                const STOP_DAYS_KEY_RE = /stop.*days?|stoppage.*days?|detention.*days?/i;
                let stopDaysEntry: [string, unknown] | null = null;
                const QUALIFICATION_KEY_RE = /^(?:officer_?|inspector_?|manual_?)?qualification$/i;
                const PESTICIDE_DRAWN_DATE_KEY_RE = /^sample_?drawn_?date$/i;
                let flatEntries = flatEntriesAll.filter(
                  ([key]) =>
                    !RECORD_ADDRESS_KEY_RE.test(key) &&
                    !QUALIFICATION_KEY_RE.test(key) &&
                    !(isPesticideRecord && PESTICIDE_DRAWN_DATE_KEY_RE.test(key)) &&
                    key.toLowerCase() !== shownLicenceKey &&
                    key.toLowerCase() !== shownNoticeKey
                );
                if (isOrderRecord) {
                  // Stop-sale style orders: pull the stop period out for the
                  // enforcement card and drop redundant order-date fields.
                  const stopIdx = flatEntries.findIndex(([key]) => STOP_DAYS_KEY_RE.test(key));
                  if (stopIdx !== -1) {
                    stopDaysEntry = flatEntries[stopIdx];
                    flatEntries = flatEntries.filter((_, i) => i !== stopIdx);
                  }
                  flatEntries = flatEntries.filter(([key]) => !ORDER_DATE_KEY_RE.test(key));
                }
                if (flatEntries.length === 0 && !stopDaysEntry) return null;

                const labOrEnforcementGroup = getLabOrEnforcementGroupTitle(selectedRecord);
                const GROUP_DEFS: { title: string; te: string; pattern: RegExp }[] = [
                  ...(isOrderRecord
                    ? []
                    : [{
                        title: 'Sample / Product Details',
                        te: 'నమూనా / ఉత్పత్తి వివరాలు',
                        pattern: /^(?:no|.*(?:sample|sampling|batch|lot|code|product|fertiliz|pesticide|insecticide|seed|crop|variety|trade|technical|activeingredient|formulation|composition|micronutrient|watersoluble|physical.*condition|physicalcondition|quantity|grade|stock|commodity|schedule|specification|invoice|memo|order|notice|seizure|stop|mrp|price|bag|packet|expiry|manufactur|regist|drawn|collection|source|supply|pack)).*$/i,
                      }]),
                  {
                    title: labOrEnforcementGroup.title,
                    te: labOrEnforcementGroup.te,
                    pattern: /inspection|visit|sign|status|observ|finding|result|test|lab|report|dispatch|receiv|issue|deadline|enclosure|violation|clause|section|act/i,
                  },
                  ...(isPesticideRecord || isSeedRecord || isFertilizerRecord
                    ? []
                    : [{
                        title: 'Other Details',
                        te: 'ఇతర వివరాలు',
                        pattern: /.*/,
                      }]),
                  {
                    title: 'Officer Details',
                    te: 'అధికారి వివరాలు',
                    pattern: /officer|inspector|designation|hrms|pincode|pin_?code|\bpin\b|mandal|district|division|place|location|premises|office|zone|region|village|street|road|door/i,
                  },
                ];

                const grouped = GROUP_DEFS.map((g) => ({
                  ...g,
                  entries: [] as [string, unknown][],
                }));
                const MATCH_PRIORITY = ['Officer Details', 'Sample / Product Details', labOrEnforcementGroup.title, 'Other Details'];
                for (const entry of flatEntries) {
                  const [key] = entry;
                  const group = MATCH_PRIORITY
                    .map((title) => grouped.find((g) => g.title === title))
                    .find((g) => g && g.pattern.test(key));
                  if (group) group.entries.push(entry);
                }

                // Preferred ordering inside groups: product/seed name, variety,
                // batch/lot, quantity, then code — remaining keys keep order.
                const ENTRY_PRIORITY: RegExp[] = [
                  /^no$/i,
                  /sample.*serial|serial.*number/i,
                  /^crop$|seed.*name|crop.*name|product.*name|fertiliz.*name|fertiliser.*name|trade.*name|insecticide.*name|pesticide.*name|name.*(seed|crop|product)/i,
                  /variety/i,
                  /technical.*name|technicalname/i,
                  /active.*ingredient|activeingredient/i,
                  /formulation/i,
                  /composition|micronutrient.*checkbox|watersoluble.*checkbox/i,
                  /batch|lot/i,
                  /quantity/i,
                  /code/i,
                  /manufacture.*date|manufacturedate|date.*manufacture/i,
                  /expir/i,
                  /sampling.*date|date.*sampling/i,
                  /manufactured.*by|manufacturedby|manufacture.*by/i,
                ];
                const OFFICER_PRIORITY: RegExp[] = [
                  /officer.*name|inspector.*name/i,
                  /designation/i,
                  /hrms/i,
                  /mandal/i,
                  /division/i,
                  /district/i,
                  /pincode|pin_?code|\bpin\b/i,
                ];
                const rankOf = (key: string, priorityList: RegExp[]) => {
                  const idx = priorityList.findIndex((p) => p.test(key));
                  return idx === -1 ? priorityList.length : idx;
                };
                for (const g of grouped) {
                  const priorityList = g.title === 'Officer Details' ? OFFICER_PRIORITY : ENTRY_PRIORITY;
                  g.entries = g.entries
                    .map((e, i) => ({ e, i }))
                    .sort((a, b) => rankOf(a.e[0], priorityList) - rankOf(b.e[0], priorityList) || a.i - b.i)
                    .map((x) => x.e);
                }

                // Stop-sale orders: show the notice reference and stop period
                // first inside the Enforcement / Lab Details card.
                if (noticeEntry || stopDaysEntry) {
                  const enforcementGroup = grouped.find((g) => g.title === labOrEnforcementGroup.title);
                  if (enforcementGroup) {
                    const injected: [string, unknown][] = (
                      [noticeEntry, stopDaysEntry].filter(Boolean) as [string, unknown][]
                    ).map((entry): [string, unknown] =>
                      entry === noticeEntry ? ['stopSaleNoticeNo', entry[1]] : entry
                    );
                    enforcementGroup.entries.unshift(...injected);
                  }
                }

                const humanize = (key: string) =>
                  key
                    .replace(/([A-Z])/g, ' $1')
                    .replace(/_/g, ' ')
                    .replace(/^./, (s) => s.toUpperCase());

                const renderValue = (val: unknown) => {
                  if (typeof val === 'boolean') return val ? t('Yes', 'అవును') : t('No', 'కాదు');
                  if (Array.isArray(val)) {
                    return val.every((v) => typeof v !== 'object')
                      ? val.map((v) => String(v)).join(', ')
                      : JSON.stringify(val);
                  }
                  return String(val);
                };

                const sections = grouped.filter((g) => g.entries.length > 0);

                return (
                  <div className="space-y-3">
                    {sections.map((section) => (
                      <div key={section.title} className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-4 text-xs">
                        <h4 className="font-bold text-slate-700 dark:text-slate-300 border-b border-slate-200/60 dark:border-slate-700/60 pb-1.5 mb-2">
                          {t(section.title, section.te)}
                        </h4>
                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {section.entries.map(([key, val]) => {
                            const renderedVal = renderValue(val);
                            return (
                              <div key={key} className="flex flex-col">
                                <span className="text-[11px] font-medium text-slate-400">{humanize(key)}</span>
                                <span className="font-semibold text-slate-700 dark:text-slate-200 break-words" title={renderedVal}>
                                  {renderedVal}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer Actions */}
            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-slate-800 print:hidden">
              <button
                type="button"
                onClick={() => {
                  document.body.classList.add('printing-record-summary');
                  window.addEventListener('afterprint', () => {
                    document.body.classList.remove('printing-record-summary');
                  }, { once: true });
                  try {
                    window.print();
                  } catch {
                    document.body.classList.remove('printing-record-summary');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Printer className="h-4 w-4" />
                <span>{t('Print Summary', 'ప్రింట్ చేయండి')}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
              >
                {t('Close', 'మూసివేయి')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 backdrop-blur-xs sm:p-4">
          <div className="flex h-[90vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900 overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-800 sm:px-5 sm:py-3">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {previewDoc.doc.document_name}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => previewDoc.url && window.open(previewDoc.url, '_blank', 'noopener')}
                  disabled={!previewDoc.url}
                  className="rounded-lg bg-slate-100 p-2 text-slate-700 hover:bg-slate-200 disabled:opacity-40 dark:bg-slate-800 dark:text-slate-300"
                  title={t('Open in Browser', 'బ్రౌజర్‌లో తెరవండి')}
                  aria-label={t('Open in Browser', 'బ్రౌజర్‌లో తెరవండి')}
                >
                  <ExternalLink className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(previewDoc.doc)}
                  className="rounded-lg bg-emerald-600 p-2 text-white hover:bg-emerald-700"
                  title={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                  aria-label={t('Download Document', 'పత్రం డౌన్‌లోడ్')}
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (previewDoc.url) URL.revokeObjectURL(previewDoc.url);
                    setPreviewDoc(null);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-slate-100 dark:bg-slate-950">
              {(() => {
                if (!previewDoc.url) {
                  return (
                    <div className="flex h-full flex-col items-center justify-center gap-3">
                      <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                        {t('Loading preview…', 'ప్రివ్యూ లోడ్ అవుతోంది…')}
                      </p>
                    </div>
                  );
                }
                const url = previewDoc.url;
                const mime = previewDoc.doc.mime_type || '';
                const canInlinePreview =
                  previewDoc.doc.file_format === 'pdf' ||
                  mime === 'application/pdf' ||
                  mime.startsWith('image/') ||
                  previewDoc.doc.file_format === 'txt' ||
                  mime.startsWith('text/');

                // Mobile browsers (iOS Safari) cannot render PDFs in iframes —
                // show a fallback card that opens the file in the browser viewer.
                if (!canInlinePreview || (isMobileDevice && previewDoc.doc.file_format === 'pdf')) {
                  return (
                    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <FileText className="h-7 w-7" />
                      </div>
                      <p className="max-w-xs text-xs font-semibold text-slate-600 dark:text-slate-300">
                        {isMobileDevice
                          ? t('Inline preview is not supported on this device for this file type.', 'ఈ పరికరంలో ఈ ఫైల్ రకానికి ప్రివ్యూ మద్దతు లేదు.')
                          : t('Preview is not supported for this file format.', 'ఈ ఫైల్ ఫార్మాట్‌కు ప్రివ్యూ మద్దతు లేదు.')}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => window.open(url, '_blank', 'noopener')}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>{t('Open in Browser', 'బ్రౌజర్‌లో తెరవండి')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(previewDoc.doc)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t('Download', 'డౌన్‌లోడ్')}</span>
                        </button>
                      </div>
                    </div>
                  );
                }

                return (
                  <iframe
                    src={url}
                    title="Document Preview"
                    className="h-full w-full border-none"
                  />
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Rename Document Modal */}
      {renameDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {t('Rename Document', 'పత్రం పేరు మార్చండి')}
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {t('Updates the document name in your records. The stored file stays unchanged.', 'రికార్డులలో పత్రం పేరును అప్‌డేట్ చేస్తుంది. నిల్వ చేసిన ఫైల్ మారదు.')}
            </p>
            <div className="mt-4">
              <input
                type="text"
                value={renameInput}
                onChange={(e) => setRenameInput(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs sm:text-sm text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameDoc(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {t('Cancel', 'రద్దు')}
              </button>
              <button
                type="button"
                onClick={() => void handleSaveRename()}
                disabled={!renameInput.trim()}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {t('Save Changes', 'భద్రపరచు')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Document Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(docToDelete)}
        title={t('Delete Archived Document', 'పత్రాన్ని తొలగించాలా?')}
        message={t(
          `Are you sure you want to delete ${docToDelete?.document_name}? This action cannot be undone.`,
          `మీరు ఖచ్చితంగా ${docToDelete?.document_name}ని తొలగించాలనుకుంటున్నారా? ఈ చర్యను రద్దు చేయలేరు.`
        )}
        confirmLabel={t('Delete Permanently', 'శాశ్వతంగా తొలగించు')}
        cancelLabel={t('Cancel', 'రద్దు')}
        onConfirm={() => void handleDeleteDocument()}
        onCancel={() => setDocToDelete(null)}
      />

      {/* Delete Form Record Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(recordToDelete)}
        title={t('Delete Officer Record', 'రికార్డును తొలగించాలా?')}
        message={t(
          `Are you sure you want to delete ${recordToDelete?.referenceNumber || 'this record'}? This action cannot be undone.`,
          `మీరు ఖచ్చితంగా ${recordToDelete?.referenceNumber || 'ఈ రికార్డును'} తొలగించాలనుకుంటున్నారా? ఈ చర్యను రద్దు చేయలేరు.`
        )}
        confirmLabel={t('Delete Permanently', 'శాశ్వతంగా తొలగించు')}
        cancelLabel={t('Cancel', 'రద్దు')}
        onConfirm={() => void handleDeleteRecord()}
        onCancel={() => setRecordToDelete(null)}
      />

      {/* Bulk Delete Confirmation Dialog (admin multi-select) */}
      <ConfirmDialog
        open={Boolean(bulkDeleteTargets)}
        title={t('Delete selected items?', 'ఎంచుకున్న అంశాలను తొలగించాలా?')}
        message={t(
          `${bulkDeleteTargets?.length ?? 0} item(s) will be permanently deleted, including cloud copies and attachments. This cannot be undone.`,
          `${bulkDeleteTargets?.length ?? 0} అంశాలు, క్లౌడ్ కాపీలు & అటాచ్‌మెంట్‌లతో శాశ్వతంగా తొలగించబడతాయి. ఈ చర్యను రద్దు చేయలేరు.`
        )}
        confirmLabel={bulkDeleting ? t('Deleting…', 'తొలగిస్తోంది…') : t('Delete Permanently', 'శాశ్వతంగా తొలగించు')}
        cancelLabel={t('Cancel', 'రద్దు')}
        onConfirm={() => void handleBulkDelete()}
        onCancel={() => {
          if (!bulkDeleting) setBulkDeleteTargets(null);
        }}
      />

      <ToastContainer toasts={toast.toasts} removeToast={toast.removeToast} />
    </div>
  );
}

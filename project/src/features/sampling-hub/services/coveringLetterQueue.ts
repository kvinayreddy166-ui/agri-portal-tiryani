import { safeStorage } from '../../../shared/lib/safeStorage';
import { OfficerCloudSyncService } from '../../officers-toolkit/services/officerCloudSyncService';
import type { StatutoryCommodity } from '../../auth/types/officerAuth';
import { buildPesticideProductDescription } from '../lib/pesticideProductDescription';

// Single source of truth for the covering-letter sample queues.
// NOTE: keep keys in sync with OFFICER_LOCAL_STORAGE_KEYS.SAMPLES in
// officers-toolkit/services/officerCloudSyncService.ts — the tracker and
// records hub read the same keys.
export const COVERING_LETTER_QUEUE_KEYS: Record<StatutoryCommodity, string> = {
  fertilizer: 'tiryani-covering-letter-queue',
  pesticide: 'tiryani-pesticide-covering-letter-queue',
  seed: 'tiryani-seed-covering-letter-queue',
};

export type CoveringLetterQueueItem = Record<string, unknown> & { sampleCode: string };

export type CoveringLetterUpsertResult = 'added' | 'updated' | 'unchanged';

// Fields compared to detect whether a re-download changed the queued sample.
// Tracker-written fields (labStatus, dispatchedAt, ...) are intentionally excluded.
const TRACKED_FIELDS: Record<StatutoryCommodity, string[]> = {
  fertilizer: ['fertilizerName', 'quantity', 'dateOfSampling', 'batchNo', 'firmName', 'firmAddress', 'dealerManufacturerImporterName'],
  pesticide: ['tradeName', 'technicalName', 'activeIngredient', 'formulationType', 'dateOfSampling', 'batchNo', 'firmName', 'firmAddress', 'manufacturedBy', 'manufactureDate', 'expiryDate'],
  seed: ['seedName', 'variety', 'quantity', 'dateOfSampling', 'isCotton', 'batchNo', 'firmName', 'firmAddress', 'sourceOfSupply', 'packingDate'],
};

function notifyQueueChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('local-storage-update'));
  }
}

export function readCoveringLetterQueue(commodity: StatutoryCommodity): CoveringLetterQueueItem[] {
  try {
    const raw = safeStorage.getItem(COVERING_LETTER_QUEUE_KEYS[commodity]);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as CoveringLetterQueueItem[]) : [];
  } catch {
    return [];
  }
}

function writeCoveringLetterQueue(commodity: StatutoryCommodity, items: CoveringLetterQueueItem[]) {
  safeStorage.setItem(COVERING_LETTER_QUEUE_KEYS[commodity], JSON.stringify(items));
  notifyQueueChanged();
}

/**
 * Upserts a sample into the commodity's covering-letter queue (deduped by
 * sampleCode) and syncs it to the officer_samples cloud table so the record
 * exists as soon as the forms are downloaded — not only at letter preview.
 */
export function upsertCoveringLetterSample(
  commodity: StatutoryCommodity,
  item: CoveringLetterQueueItem
): CoveringLetterUpsertResult {
  const sampleCode = String(item.sampleCode || '').trim();
  if (!sampleCode) return 'unchanged';

  const queue = readCoveringLetterQueue(commodity);
  // upsert is only invoked on document download/issue — stamp issuedAt so
  // unissued covering-letter queue drafts are never synced or listed as records.
  const issuedAt = String((queue[queue.findIndex((e) => String(e.sampleCode || '').trim() === sampleCode)]?.issuedAt) || '');
  const normalized: CoveringLetterQueueItem = {
    ...item,
    sampleCode,
    issuedAt: issuedAt || new Date().toISOString(),
  };
  const existingIndex = queue.findIndex((entry) => String(entry.sampleCode || '').trim() === sampleCode);

  let result: CoveringLetterUpsertResult;
  if (existingIndex === -1) {
    queue.push(normalized);
    result = 'added';
  } else {
    const existing = queue[existingIndex];
    const hasChanged = TRACKED_FIELDS[commodity].some(
      (field) => String(existing[field] ?? '') !== String(normalized[field] ?? '')
    );
    if (!hasChanged) {
      result = 'unchanged';
    } else {
      queue[existingIndex] = normalized;
      result = 'updated';
    }
  }

  if (result !== 'unchanged') {
    writeCoveringLetterQueue(commodity, queue);
  }

  // Register/update the sample record in the cloud (no-op when offline).
  void OfficerCloudSyncService.syncSampleMemo(commodity, normalized);

  return result;
}

export function removeCoveringLetterSample(commodity: StatutoryCommodity, sampleCode: string): boolean {
  const queue = readCoveringLetterQueue(commodity);
  const next = queue.filter((entry) => String(entry.sampleCode || '').trim() !== sampleCode.trim());
  if (next.length === queue.length) return false;
  writeCoveringLetterQueue(commodity, next);
  return true;
}

const normalizeSampleCodeKey = (value: unknown) =>
  String(value ?? '').trim().toUpperCase().replace(/\s+/g, '');

/** Dealer/firm name key for duplicate-code comparisons (case/space-insensitive). */
export const normalizeDealerKey = (value: unknown) =>
  String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

export interface QueuedSampleCodeMatch {
  sampleCode: string;
  firmName?: string;
  dateOfSampling?: string;
  productLabel?: string;
}

/** Queue entries (this device's covering-letter queue) whose code matches, ignoring case/spacing. */
export function findQueuedSampleCodeMatches(
  commodity: StatutoryCommodity,
  sampleCode: string
): QueuedSampleCodeMatch[] {
  const target = normalizeSampleCodeKey(sampleCode);
  if (!target) return [];
  return readCoveringLetterQueue(commodity)
    .filter((entry) => normalizeSampleCodeKey(entry.sampleCode) === target)
    .map((entry) => ({
      sampleCode: String(entry.sampleCode || ''),
      firmName: entry.firmName ? String(entry.firmName) : undefined,
      dateOfSampling: entry.dateOfSampling ? String(entry.dateOfSampling) : undefined,
      productLabel: describeSampleProduct(commodity, entry),
    }));
}

export interface SampleProductBadge {
  sampleCode: string;
  label: string;
}

/**
 * Human-readable product label for a queued sample, used for badges on
 * archived sample documents in the Records Hub:
 * - fertilizer → fertilizer name
 * - pesticide  → trade name + active ingredient + formulation (with intelligent deduplication)
 * - seed       → crop - variety
 */
export function describeSampleProduct(commodity: StatutoryCommodity, item: CoveringLetterQueueItem): string {
  const text = (value: unknown) => String(value ?? '').trim();
  if (commodity === 'fertilizer') {
    return text(item.fertilizerName) || text(item.productName) || 'Sample';
  }
  if (commodity === 'pesticide') {
    // Use intelligent deduplication for pesticide product descriptions
    const tradeName = text(item.tradeName) || '';
    const activeIngredient = text(item.activeIngredient) || '';
    const formulationType = text(item.formulationType) || '';

    // If we have trade name, active ingredient, or formulation, use deduplication
    if (tradeName || activeIngredient || formulationType) {
      const deduplicated = buildPesticideProductDescription(tradeName, activeIngredient, formulationType);
      if (deduplicated) return deduplicated;
    }

    // Fallback to existing behavior
    return text(item.technicalName) || text(item.tradeName) || text(item.productName) || 'Sample';
  }
  const crop = text(item.seedName) || text(item.crop);
  const variety = text(item.variety);
  return [crop && variety ? `${crop} (${variety})` : crop || variety].filter(Boolean)[0] || 'Sample';
}

/** Builds the product badge list stored in document archive metadata. */
export function buildSampleProductBadges(
  commodity: StatutoryCommodity,
  items: CoveringLetterQueueItem[]
): SampleProductBadge[] {
  return items
    .map((item) => ({
      sampleCode: String(item.sampleCode || '').trim(),
      label: describeSampleProduct(commodity, item),
    }))
    .filter((badge) => badge.sampleCode.length > 0);
}

/** Increments the numeric serial portion of a covering letter reference number. */
export function incrementSerialNumber(letterNumber: string): string {
  if (!letterNumber) return letterNumber;

  // Pattern 0: Alphanumeric serial at the beginning (e.g., "C1/MAO/TRN/FRT-QC/2026-27/01" to "C2/...")
  const alphaStartMatch = letterNumber.match(/^([A-Za-z])(\d+)(\/.*)$/);
  if (alphaStartMatch) {
    const [, letter, serial, rest] = alphaStartMatch;
    const incremented = (parseInt(serial, 10) + 1).toString().padStart(serial.length, '0');
    return `${letter}${incremented}${rest}`;
  }

  // Pattern 1: Serial at the beginning (e.g., "001/MAO/TRN/FRT-QC/2026-27")
  const startMatch = letterNumber.match(/^(\d+)(\/.*)$/);
  if (startMatch) {
    const [, serial, rest] = startMatch;
    const incremented = (parseInt(serial, 10) + 1).toString().padStart(serial.length, '0');
    return `${incremented}${rest}`;
  }

  // Pattern 2: Serial at the end (e.g., "MAO/TRN/FRT-QC/2026-27/01")
  const endMatch = letterNumber.match(/^(.*)\/(\d+)$/);
  if (endMatch) {
    const [, prefix, serial] = endMatch;
    const incremented = (parseInt(serial, 10) + 1).toString().padStart(serial.length, '0');
    return `${prefix}/${incremented}`;
  }

  // Pattern 3: Serial in middle (e.g., "MAO/TRN/FRT-QC/01/2026-27")
  const middleMatch = letterNumber.match(/^([^\d]+)\/(\d+)\/(.*)$/);
  if (middleMatch) {
    const [, prefix, serial, suffix] = middleMatch;
    const incremented = (parseInt(serial, 10) + 1).toString().padStart(serial.length, '0');
    return `${prefix}/${incremented}/${suffix}`;
  }

  return letterNumber;
}

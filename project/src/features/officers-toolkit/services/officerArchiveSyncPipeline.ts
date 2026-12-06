import { supabase } from '../../../shared/lib/supabase';
import type { StatutoryCommodity, StatutoryOrderType } from '../../auth/types/officerAuth';
import type { OfficerDocumentArchiveRecord } from '../types/officerArchiveTypes';
import { isCoveringLetterSamplePayload, type UnifiedOfficerRecord } from './officerCloudSyncService';
import { fetchCurrentOfficerProfile, enrichMetadataWithJurisdiction } from './officerJurisdictionService';

export interface ArchiveBackfillSummary {
  scanned: number;
  skippedCoveringLetters: number;
  alreadySynced: number;
  backfilledSamples: number;
  backfilledOrders: number;
  backfilledInspections: number;
  errors: string[];
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const pick = (...vals: unknown[]) => vals.map((v) => String(v ?? '').trim()).find(Boolean) || '';

function normalizeIsoDate(raw: unknown): string {
  const str = String(raw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const dmyMatch = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

export function isArchivedCoveringLetter(doc: OfficerDocumentArchiveRecord): boolean {
  const mod = String(doc.source_module || '').toLowerCase();
  const name = String(doc.document_name || '').toLowerCase();
  return (
    mod.includes('covering_letter') ||
    mod.includes('coveringletter') ||
    name.includes('covering_letter') ||
    name.includes('covering letter') ||
    isCoveringLetterSamplePayload(doc.metadata_json)
  );
}

function resolveDocCommodity(doc: OfficerDocumentArchiveRecord): StatutoryCommodity {
  const metaCommodity = String((doc.metadata_json as Record<string, unknown> | undefined)?.commodity ?? '').toLowerCase();
  if (metaCommodity === 'fertilizer' || metaCommodity === 'pesticide' || metaCommodity === 'seed') {
    return metaCommodity;
  }
  const mod = String(doc.source_module || '').toLowerCase();
  if (mod.includes('pesticide') || mod.includes('insecticide')) return 'pesticide';
  if (mod.includes('seed')) return 'seed';
  return 'fertilizer';
}

function resolveOrderType(doc: OfficerDocumentArchiveRecord): StatutoryOrderType {
  const mod = String(doc.source_module || '').toLowerCase();
  const name = String(doc.document_name || '').toLowerCase();
  if (mod.includes('seizure') || name.includes('seizure')) return 'seizure';
  if (mod.includes('revoc') || name.includes('rsn') || name.includes('revoc')) return 'revocation';
  if (doc.document_category === 'notice' || mod.includes('show_cause') || name.includes('show_cause') || name.includes('scn')) {
    return 'show_cause';
  }
  return 'stop_sale';
}

function buildExistingKeySet(existingRecords: UnifiedOfficerRecord[]): Set<string> {
  const keys = new Set<string>();
  for (const rec of existingRecords) {
    const refNorm = norm(rec.referenceNumber);
    if (rec.category === 'sample') {
      if (refNorm && refNorm !== 'n/a') keys.add(`sample:${rec.commodity}:${refNorm}`);
      keys.add(`sample-entity:${rec.commodity}:${refNorm}:${norm(rec.entityName)}:${norm(rec.recordDate)}`);
    } else if (rec.category === 'order') {
      keys.add(`order:${norm(rec.subType)}:${rec.commodity}:${refNorm}:${norm(rec.entityName)}`);
    } else {
      keys.add(`inspection:${rec.commodity}:${refNorm}:${norm(rec.entityName)}:${norm(rec.recordDate)}`);
    }
  }
  return keys;
}

/**
 * Automatically mirrors a single non-covering-letter archived document into the
 * corresponding structured Supabase table (`officer_samples`, `officer_statutory_orders`,
 * or `officer_inspections`) if not already present.
 */
export async function syncArchivedDocumentToStructuredRecord(
  doc: OfficerDocumentArchiveRecord
): Promise<{ synced: boolean; target?: 'sample' | 'order' | 'inspection'; error?: string }> {
  if (isArchivedCoveringLetter(doc)) return { synced: false };
  if (
    doc.document_category !== 'sample' &&
    doc.document_category !== 'order' &&
    doc.document_category !== 'notice' &&
    doc.document_category !== 'inspection'
  ) {
    return { synced: false };
  }

  const officerId = doc.user_id;
  if (!officerId || officerId === 'anonymous' || officerId === 'guest') {
    return { synced: false, error: 'Missing authenticated officer_id' };
  }

  const profile = await fetchCurrentOfficerProfile(officerId);
  const meta = enrichMetadataWithJurisdiction(
    (doc.metadata_json && typeof doc.metadata_json === 'object' ? doc.metadata_json : {}) as Record<string, unknown>,
    profile
  );
  const payload = (meta.payload && typeof meta.payload === 'object' ? meta.payload : {}) as Record<string, unknown>;
  const commodity = resolveDocCommodity(doc);

  try {
    if (doc.document_category === 'sample') {
      const sampleCode =
        pick(doc.document_number, meta.codeNo, meta.sampleCode, payload.codeNumber, payload.sampleCode, payload.codeNo) ||
        doc.document_name;
      const firmName = pick(meta.firmName, meta.dealerName, payload.dealerName, payload.firmName) || 'N/A';
      const dateOfSampling = normalizeIsoDate(
        pick(meta.samplingDate, payload.samplingDate, payload.date, doc.document_date, doc.created_at)
      );
      const batchNo = pick(meta.batchNo, payload.batchNo, payload.batchNumber, payload.lotNo, payload.batchDetails) || 'N/A';

      const { data: existing } = await supabase
        .from('officer_samples')
        .select('id')
        .eq('officer_id', officerId)
        .eq('commodity', commodity)
        .eq('sample_code', sampleCode)
        .limit(1);

      if (existing && existing.length > 0) return { synced: false };

      const { error } = await supabase.from('officer_samples').insert({
        officer_id: officerId,
        commodity,
        sample_code: sampleCode,
        firm_name: firmName,
        date_of_sampling: dateOfSampling,
        batch_no: batchNo,
        covering_letter_json: meta,
        lab_status: 'PENDING',
      } as never);
      if (error) return { synced: false, error: error.message };
      return { synced: true, target: 'sample' };
    }

    if (doc.document_category === 'inspection') {
      const licenseNumber =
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
      const firmName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
      const inspectionDate = normalizeIsoDate(
        pick(doc.document_date, meta.inspectionDate, payload.inspectionDate, doc.created_at)
      );

      const { data: existing } = await supabase
        .from('officer_inspections')
        .select('id')
        .eq('officer_id', officerId)
        .eq('inspection_type', commodity)
        .eq('firm_name', firmName)
        .eq('inspection_date', inspectionDate)
        .limit(1);

      if (existing && existing.length > 0) return { synced: false };

      const { error } = await supabase.from('officer_inspections').insert({
        officer_id: officerId,
        inspection_type: commodity,
        firm_name: firmName,
        license_number: licenseNumber,
        inspection_date: inspectionDate,
        findings_json: meta,
      } as never);
      if (error) return { synced: false, error: error.message };
      return { synced: true, target: 'inspection' };
    }

    const orderType = resolveOrderType(doc);
    const orderNumber =
      pick(doc.document_number, meta.orderNumber, meta.noticeNumber, meta.memoNumber, meta.refNumber, payload.orderNumber, payload.noticeNumber) ||
      doc.document_name;
    const firmName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
    const orderDate = normalizeIsoDate(
      pick(doc.document_date, meta.noticeDate, meta.orderDate, payload.noticeDate, payload.orderDate, doc.created_at)
    );
    const mandal = pick(meta.mandal, meta.manualMandal, payload.mandal, payload.manualMandal);
    const district = pick(meta.district, meta.manualDistrict, payload.district, payload.manualDistrict);

    const { data: existing } = await supabase
      .from('officer_statutory_orders')
      .select('id')
      .eq('officer_id', officerId)
      .eq('order_type', orderType)
      .eq('order_number', orderNumber)
      .eq('firm_name', firmName)
      .limit(1);

    if (existing && existing.length > 0) return { synced: false };

    const { error } = await supabase.from('officer_statutory_orders').insert({
      officer_id: officerId,
      order_type: orderType,
      commodity,
      order_number: orderNumber,
      order_date: orderDate,
      firm_name: firmName,
      mandal,
      district,
      payload_json: meta,
    } as never);
    if (error) return { synced: false, error: error.message };
    return { synced: true, target: 'order' };
  } catch (err) {
    return { synced: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Backfills missing structured records (`officer_samples`, `officer_statutory_orders`,
 * `officer_inspections`) from archived non-covering-letter documents across all
 * districts and mandals.
 */
export async function backfillMissingRecordsFromArchive(options: {
  documents: OfficerDocumentArchiveRecord[];
  existingRecords: UnifiedOfficerRecord[];
  dryRun?: boolean;
}): Promise<ArchiveBackfillSummary> {
  const { documents, existingRecords, dryRun = false } = options;
  const summary: ArchiveBackfillSummary = {
    scanned: documents.length,
    skippedCoveringLetters: 0,
    alreadySynced: 0,
    backfilledSamples: 0,
    backfilledOrders: 0,
    backfilledInspections: 0,
    errors: [],
  };

  const seenKeys = buildExistingKeySet(existingRecords);

  for (const doc of documents) {
    if (isArchivedCoveringLetter(doc)) {
      summary.skippedCoveringLetters += 1;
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
    const commodity = resolveDocCommodity(doc);

    if (doc.document_category === 'sample') {
      const sampleCode =
        pick(doc.document_number, meta.codeNo, meta.sampleCode, payload.codeNumber, payload.sampleCode, payload.codeNo) ||
        doc.document_name;
      const firmName = pick(meta.firmName, meta.dealerName, payload.dealerName, payload.firmName) || 'N/A';
      const dateOfSampling = normalizeIsoDate(
        pick(meta.samplingDate, payload.samplingDate, payload.date, doc.document_date, doc.created_at)
      );
      const refNorm = norm(sampleCode);
      const key =
        refNorm && refNorm !== 'n/a' && refNorm !== norm(doc.document_name)
          ? `sample:${commodity}:${refNorm}`
          : `sample-entity:${commodity}:${refNorm}:${norm(firmName)}:${norm(dateOfSampling)}`;

      if (seenKeys.has(key)) {
        summary.alreadySynced += 1;
        continue;
      }
      seenKeys.add(key);

      if (dryRun) {
        summary.backfilledSamples += 1;
        continue;
      }

      const res = await syncArchivedDocumentToStructuredRecord(doc);
      if (res.synced) summary.backfilledSamples += 1;
      else if (res.error) summary.errors.push(`${sampleCode}: ${res.error}`);
      continue;
    }

    if (doc.document_category === 'inspection') {
      const licenseNumber =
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
      const firmName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
      const inspectionDate = normalizeIsoDate(
        pick(doc.document_date, meta.inspectionDate, payload.inspectionDate, doc.created_at)
      );
      const key = `inspection:${commodity}:${norm(licenseNumber)}:${norm(firmName)}:${norm(inspectionDate)}`;
      if (seenKeys.has(key)) {
        summary.alreadySynced += 1;
        continue;
      }
      seenKeys.add(key);

      if (dryRun) {
        summary.backfilledInspections += 1;
        continue;
      }

      const res = await syncArchivedDocumentToStructuredRecord(doc);
      if (res.synced) summary.backfilledInspections += 1;
      else if (res.error) summary.errors.push(`${firmName}: ${res.error}`);
      continue;
    }

    const orderType = resolveOrderType(doc);
    const orderNumber =
      pick(doc.document_number, meta.orderNumber, meta.noticeNumber, meta.memoNumber, meta.refNumber, payload.orderNumber, payload.noticeNumber) ||
      doc.document_name;
    const firmName = pick(meta.firmName, meta.dealerName, payload.firmName, payload.dealerName) || 'N/A';
    const key = `order:${norm(orderType)}:${commodity}:${norm(orderNumber)}:${norm(firmName)}`;
    if (seenKeys.has(key)) {
      summary.alreadySynced += 1;
      continue;
    }
    seenKeys.add(key);

    if (dryRun) {
      summary.backfilledOrders += 1;
      continue;
    }

    const res = await syncArchivedDocumentToStructuredRecord(doc);
    if (res.synced) summary.backfilledOrders += 1;
    else if (res.error) summary.errors.push(`${orderNumber}: ${res.error}`);
  }

  return summary;
}

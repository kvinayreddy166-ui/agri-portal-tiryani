import { describe, it, expect } from 'vitest';
import {
  enrichMetadataWithJurisdiction,
  getOfficerJurisdictionDefaults,
  resolveDivisionForMandal,
} from './officerJurisdictionService';
import {
  backfillMissingRecordsFromArchive,
  isArchivedCoveringLetter,
} from './officerArchiveSyncPipeline';
import { patchEmptyOfficerFields } from '../hooks/useOfficerJurisdictionAutofill';
import type { OfficerProfile } from '../../auth/types/officerAuth';
import type { OfficerDocumentArchiveRecord } from '../types/officerArchiveTypes';
import type { UnifiedOfficerRecord } from './officerCloudSyncService';

const SAMPLE_PROFILE: OfficerProfile = {
  id: 'officer-chennur',
  full_name: 'Kolipaka Yamini',
  designation: 'Mandal Agriculture Officer',
  qualification: 'B.Sc (Ag.)',
  hrms_id: 'HRMS-1001',
  district: 'Mancherial',
  division: '',
  mandal: 'Chennur',
  phone: '8977750762',
  email: 'yamini@telangana.gov.in',
  role: 'officer',
  status: 'active',
  created_at: '',
  updated_at: '',
};

describe('officerJurisdictionService & officerArchiveSyncPipeline', () => {
  it('resolves division and jurisdiction defaults from officer profile', () => {
    expect(resolveDivisionForMandal('Mancherial', 'Chennur')).toBe('Chennur');
    const defaults = getOfficerJurisdictionDefaults(SAMPLE_PROFILE);
    expect(defaults.district).toBe('Mancherial');
    expect(defaults.division).toBe('Chennur');
    expect(defaults.mandal).toBe('Chennur');
    expect(defaults.officerName).toBe('Kolipaka Yamini');
  });

  it('non-destructively enriches metadata and form fields without overwriting user input', () => {
    const enriched = enrichMetadataWithJurisdiction(
      { mandal: 'Kotapally', payload: { firmName: 'Test Firm', district: '' } },
      SAMPLE_PROFILE
    );
    expect(enriched.mandal).toBe('Kotapally');
    expect(enriched.district).toBe('Mancherial');
    expect(enriched.division).toBe('Chennur');
    expect((enriched.payload as Record<string, unknown>).mandal).toBe('Chennur');
    expect((enriched.payload as Record<string, unknown>).district).toBe('Mancherial');

    const defaults = getOfficerJurisdictionDefaults(SAMPLE_PROFILE);
    const patched = patchEmptyOfficerFields(
      { officerName: 'Custom Officer', mandal: '', district: '' },
      defaults,
      { officerName: 'officerName', mandal: 'mandal', district: 'district' }
    );
    expect(patched.officerName).toBe('Custom Officer');
    expect(patched.mandal).toBe('Chennur');
    expect(patched.district).toBe('Mancherial');
  });

  it('skips covering letters and counts missing samples/orders/inspections during backfill dryRun', async () => {
    const baseDoc: OfficerDocumentArchiveRecord = {
      id: 'd1',
      user_id: 'officer-chennur',
      document_name: '4284_2026-27_FormJ.pdf',
      original_filename: '4284_2026-27_FormJ.pdf',
      document_category: 'sample',
      document_number: null,
      document_date: '2026-11-12',
      source_module: 'fertilizer_statutory',
      object_key: 'k1',
      file_format: 'pdf',
      mime_type: 'application/pdf',
      original_size: 1000,
      stored_size: 800,
      compression_status: 'compressed',
      content_hash: 'h1',
      upload_status: 'saved_to_cloud',
      version_number: 1,
      metadata_json: { codeNo: '4284/2026-27', firmName: 'FR Lahoti', commodity: 'fertilizer' },
      created_at: '2026-11-12T10:00:00Z',
      updated_at: '2026-11-12T10:00:00Z',
    };

    const coveringDoc: OfficerDocumentArchiveRecord = {
      ...baseDoc,
      id: 'd-cov',
      document_name: 'Covering_Letter.pdf',
      source_module: 'covering_letter',
      metadata_json: { sampleProducts: [{ label: 'Urea' }] },
    };

    const stopSaleDoc: OfficerDocumentArchiveRecord = {
      ...baseDoc,
      id: 'd-ss',
      document_name: 'SSN-F-2026-27.pdf',
      document_category: 'order',
      document_number: 'SSN/F/2026-27',
      source_module: 'stop_sale',
      metadata_json: { orderNumber: 'SSN/F/2026-27', firmName: 'MGC Chennur', commodity: 'fertilizer' },
    };

    expect(isArchivedCoveringLetter(coveringDoc)).toBe(true);
    expect(isArchivedCoveringLetter(baseDoc)).toBe(false);

    const existing: UnifiedOfficerRecord[] = [];
    const summary = await backfillMissingRecordsFromArchive({
      documents: [baseDoc, coveringDoc, stopSaleDoc],
      existingRecords: existing,
      dryRun: true,
    });

    expect(summary.scanned).toBe(3);
    expect(summary.skippedCoveringLetters).toBe(1);
    expect(summary.backfilledSamples).toBe(1);
    expect(summary.backfilledOrders).toBe(1);
    expect(summary.backfilledInspections).toBe(0);
  });
});

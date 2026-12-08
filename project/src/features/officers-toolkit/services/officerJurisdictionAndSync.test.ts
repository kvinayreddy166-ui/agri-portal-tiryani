import { describe, it, expect } from 'vitest';
import {
  enrichMetadataWithJurisdiction,
  enrichMetadataWithOfficerFallback,
  getOfficerAccessPolicy,
  getOfficerJurisdictionDefaults,
  normalizeOfficerDesignation,
  resolveDivisionForMandal,
  type OfficerJurisdictionEntry,
} from './officerJurisdictionService';
import {
  normalizeDistrictName,
  normalizeMandalName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';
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

  it('normalizes officer designations and enforces Admin/Elevated/DAO/ADA/MAO/AEO access policies', () => {
    expect(normalizeOfficerDesignation('District Agriculture Officer (DAO)')).toBe('DAO');
    expect(normalizeOfficerDesignation('Assistant Director of Agriculture')).toBe('ADA');
    expect(normalizeOfficerDesignation('District Nodal Officer')).toBe('DNO');
    expect(normalizeOfficerDesignation('Mandal Agriculture Officer')).toBe('MAO');
    expect(normalizeOfficerDesignation('AEO')).toBe('AEO');

    // Admin & Elevated override underlying MAO profile designation for statewide access
    const adminPolicy = getOfficerAccessPolicy({
      isAdminUser: true,
      isElevatedOfficerUser: false,
      isOfficerUser: true,
      officerProfile: SAMPLE_PROFILE,
    });
    expect(adminPolicy.scope).toBe('statewide');
    expect(adminPolicy.districtDisabled).toBe(false);
    expect(adminPolicy.divisionDisabled).toBe(false);
    expect(adminPolicy.mandalDisabled).toBe(false);
    expect(adminPolicy.canAccessCommandCenter).toBe(true);

    const elevatedPolicy = getOfficerAccessPolicy({
      isAdminUser: false,
      isElevatedOfficerUser: true,
      isOfficerUser: true,
      officerProfile: SAMPLE_PROFILE,
    });
    expect(elevatedPolicy.scope).toBe('statewide');
    expect(elevatedPolicy.isStatewide).toBe(true);
    expect(elevatedPolicy.mandalDisabled).toBe(false);

    // DAO & ADA get district-wide access with disabled district/division and enabled mandal dropdown
    const daoPolicy = getOfficerAccessPolicy({
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isOfficerUser: true,
      officerProfile: {
        ...SAMPLE_PROFILE,
        designation: 'DAO',
        district: 'Karimnagar District',
        division: 'Karimnagar',
        mandal: 'District HQ',
      },
    });
    expect(daoPolicy.scope).toBe('district');
    expect(daoPolicy.assignedDistrict).toBe('Karimnagar');
    expect(daoPolicy.assignedMandal).toBe('');
    expect(daoPolicy.districtDisabled).toBe(true);
    expect(daoPolicy.divisionDisabled).toBe(true);
    expect(daoPolicy.mandalDisabled).toBe(false);
    expect(daoPolicy.canAccessCommandCenter).toBe(true);

    const adaPolicy = getOfficerAccessPolicy({
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isOfficerUser: true,
      officerProfile: {
        ...SAMPLE_PROFILE,
        designation: 'ADA',
        district: 'Mancherial',
        division: 'Chennur',
        mandal: 'Chennur',
      },
    });
    expect(adaPolicy.scope).toBe('district');
    expect(adaPolicy.districtDisabled).toBe(true);
    expect(adaPolicy.divisionDisabled).toBe(true);
    expect(adaPolicy.mandalDisabled).toBe(false);

    // MAO is locked to assigned district, division, and mandal
    const maoPolicy = getOfficerAccessPolicy({
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isOfficerUser: true,
      officerProfile: SAMPLE_PROFILE,
    });
    expect(maoPolicy.scope).toBe('mandal');
    expect(maoPolicy.assignedDistrict).toBe('Mancherial');
    expect(maoPolicy.assignedDivision).toBe('Chennur');
    expect(maoPolicy.assignedMandal).toBe('Chennur');
    expect(maoPolicy.districtDisabled).toBe(true);
    expect(maoPolicy.divisionDisabled).toBe(true);
    expect(maoPolicy.mandalDisabled).toBe(true);
    expect(maoPolicy.canAccessCommandCenter).toBe(true);

    // AEO has zero access to Command Center and officer data
    const aeoPolicy = getOfficerAccessPolicy({
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isOfficerUser: true,
      officerProfile: {
        ...SAMPLE_PROFILE,
        designation: 'AEO',
      },
    });
    expect(aeoPolicy.scope).toBe('none');
    expect(aeoPolicy.isAeo).toBe(true);
    expect(aeoPolicy.canAccessCommandCenter).toBe(false);
    expect(aeoPolicy.canViewOfficerData).toBe(false);
    expect(aeoPolicy.districtDisabled).toBe(true);
    expect(aeoPolicy.divisionDisabled).toBe(true);
    expect(aeoPolicy.mandalDisabled).toBe(true);
  });

  it('normalizes trailing district suffix and enriches missing record metadata via officer jurisdiction lookup', () => {
    expect(normalizeDistrictName('Karimnagar District')).toBe('Karimnagar');
    expect(normalizeDistrictName('Adilabad Dist.')).toBe('Adilabad');

    const map = new Map<string, OfficerJurisdictionEntry>([
      [
        'officer-chennur',
        {
          district: 'Mancherial',
          division: 'Chennur',
          mandal: 'Chennur',
        },
      ],
      [
        'officer-ada',
        {
          district: 'Kumurambheem Asifabad',
          division: 'Asifabad',
          mandal: 'District HQ',
        },
      ],
    ]);

    const enriched = enrichMetadataWithOfficerFallback(
      { firmName: 'Laxmi Agro', manualDistrict: '' },
      'officer-chennur',
      map
    );
    expect(enriched.district).toBe('Mancherial');
    expect(enriched.division).toBe('Chennur');
    expect(enriched.mandal).toBe('Chennur');

    const adaEnriched = enrichMetadataWithOfficerFallback({}, 'officer-ada', map);
    expect(adaEnriched.district).toBe('Kumurambheem Asifabad');
    expect(adaEnriched.division).toBe('Asifabad');
    expect(adaEnriched.mandal).toBeUndefined();
  });

  it('normalizes Sirikonda / Sirkonda spelling variations in Nizamabad jurisdiction lookups', () => {
    expect(normalizeMandalName('Sirkonda')).toBe('Sirikonda');
    expect(normalizeMandalName('Sirikonda (Mandal)')).toBe('Sirikonda');
    expect(resolveDistrictForMandal('Sirkonda')).toBe('Adilabad');
    expect(resolveDivisionForMandal('Nizamabad', 'Sirkonda')).toBe(
      resolveDivisionForMandal('Nizamabad', 'Sirikonda')
    );

    const nzbMap = new Map<string, OfficerJurisdictionEntry>([
      [
        'officer-sirkonda',
        {
          district: 'Nizamabad District',
          division: 'Nizamabad Rural',
          mandal: 'Sirkonda',
        },
      ],
    ]);
    const enriched = enrichMetadataWithOfficerFallback({}, 'officer-sirkonda', nzbMap);
    expect(enriched.district).toBe('Nizamabad');
    expect(enriched.mandal).toBe('Sirikonda');
  });
});

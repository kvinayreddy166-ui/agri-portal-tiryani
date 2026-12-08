import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { Session, User } from '@supabase/supabase-js';
import { MemoryRouter } from 'react-router-dom';
import {
  OfficerRecordsHub,
  computeStorageOverviewFromDocuments,
  deriveRecordsFromArchivedDocuments,
  getDocumentSavedCategory,
  getEnforcementTrackerHref,
  getLabOrEnforcementGroupTitle,
  getLocationCandidates,
  getRecordSavedCategory,
  matchesDivisionFilter,
  matchesLocationFilters,
  matchesQuickDateFilter,
  parseRecordsHubDate,
} from './OfficerRecordsHub';
import * as AuthContextModule from '../../../shared/context/AuthContext';
import * as LanguageContextModule from '../../../shared/context/LanguageContext';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { OfficerCloudSyncService, type UnifiedOfficerRecord } from '../services/officerCloudSyncService';
import type { OfficerDocumentArchiveRecord } from '../types/officerArchiveTypes';

vi.mock('../../../shared/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    },
  },
  isAdmin: vi.fn(() => false),
  isTestUser: vi.fn(() => false),
  isDealerUser: vi.fn(() => false),
  isOfficerUser: vi.fn(() => true),
}));

describe('OfficerRecordsHub (Enhanced Cloudflare R2 Archive)', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(LanguageContextModule, 'useLanguage').mockReturnValue({
      language: 'en',
      isTelugu: false,
      toggleLanguage: vi.fn(),
      t: (en: string) => en,
    });

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'test-officer', email: 'officer@telangana.gov.in' } as unknown as User,
      session: {} as unknown as Session,
      loading: false,
      authChecked: true,
      appReady: true,
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isTestUser: false,
      isDealerUser: false,
      isOfficerUser: true,
      officerProfile: {
        id: 'test-officer',
        full_name: 'V. Reddy',
        designation: 'MAO',
        district: 'Kumurambheem Asifabad',
        mandal: 'Tiryani',
        phone: '9999999999',
        email: 'officer@telangana.gov.in',
        role: 'officer',
        status: 'active',
        created_at: '',
        updated_at: '',
      },
      dealerId: null,
      dealerName: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      registerOfficer: vi.fn(),
      signInOfficerOtp: vi.fn(),
      verifyOfficerOtp: vi.fn(),
      refreshOfficerProfile: vi.fn(),
      signInDealer: vi.fn(),
    });

    vi.spyOn(OfficerDocumentArchiveService, 'checkR2StorageHealth').mockResolvedValue({
      online: true,
      message: 'Cloud Storage Active',
    });

    vi.spyOn(OfficerDocumentArchiveService, 'getStorageOverview').mockResolvedValue({
      totalDocuments: 3,
      totalStorageBytes: 256000,
      totalOriginalBytes: 500000,
      totalStoredBytes: 256000,
      storageSavedBytes: 244000,
      compressionPercentage: 48.8,
      totalPdfs: 2,
      totalDocx: 1,
      successfullyUploaded: 2,
      pendingUploads: 1,
      failedUploads: 0,
    });

    vi.spyOn(OfficerDocumentArchiveService, 'fetchOfficerDocuments').mockResolvedValue([]);
    vi.spyOn(OfficerCloudSyncService, 'fetchAllOfficerRecords').mockResolvedValue([]);
  });

  it('renders the storage overview metric titles without original storage or storage saved cards', () => {
    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );

    expect(html).toContain('Total Documents');
    expect(html).not.toContain('Original Storage');
    expect(html).toContain('Total Storage Used');
    expect(html).not.toContain('Storage Saved');
    expect(html).toContain('Saved to Cloud');
    expect(html).toContain('Pending Uploads');
    expect(html).toContain('Failed Uploads');
  });

  it('renders records header correctly without redundant officer jurisdiction strip', () => {
    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );

    expect(html).toContain('Downloads');
    expect(html).not.toContain('Cloudflare R2 Active');
  });

  it('renders a single merged view without separate storage/records tabs', () => {
    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );

    expect(html).not.toContain('Cloud Storage');
    expect(html).not.toContain('My Records');
  });

  it('renders filter controls, search bar, and view toggles', () => {
    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );

    expect(html).toContain('All Categories');
    expect(html).toContain('Stop Sales');
    expect(html).toContain('Seizures');
    expect(html).toContain('SCN/Memos');
    expect(html).not.toContain('Statutory Orders');
    expect(html).not.toContain('Show Cause Notices');
    expect(html).toContain('Search name, firm or product');
    expect(html).toContain('List View');
  });

  it('classifies unified order records into the new saved-record categories', () => {
    const baseRecord: UnifiedOfficerRecord = {
      id: 'rec-1',
      source: 'cloud',
      category: 'order',
      subType: 'stop_sale',
      commodity: 'fertilizer',
      title: 'STOP SALE - FERTILIZER',
      referenceNumber: 'SS-001',
      entityName: 'Dealer',
      recordDate: '2026-11-07',
      location: 'Tiryani',
      details: {},
      synced: true,
      createdAt: '2026-11-07T10:00:00Z',
    };

    expect(getRecordSavedCategory({ ...baseRecord, subType: 'stop_sale' })).toBe('stop_sales');
    expect(getRecordSavedCategory({ ...baseRecord, subType: 'revocation' })).toBe('stop_sales');
    expect(getRecordSavedCategory({ ...baseRecord, subType: 'seizure' })).toBe('seizures');
    expect(getRecordSavedCategory({ ...baseRecord, subType: 'show_cause' })).toBe('scn_memos');
  });

  it('classifies archived enforcement documents by source module and category', () => {
    const makeDoc = (overrides: Partial<OfficerDocumentArchiveRecord>): OfficerDocumentArchiveRecord => ({
      id: 'doc-1',
      user_id: 'officer-1',
      document_name: 'Order.pdf',
      document_category: 'order',
      document_date: '2026-11-07',
      source_module: 'stop_sale',
      object_key: 'officers/officer-1/doc-1.pdf',
      file_format: 'pdf',
      mime_type: 'application/pdf',
      original_size: 1000,
      stored_size: 500,
      compression_status: 'compressed',
      content_hash: 'hash',
      upload_status: 'saved_to_cloud',
      version_number: 1,
      metadata_json: {},
      created_at: '2026-11-07T10:00:00Z',
      updated_at: '2026-11-07T10:00:00Z',
      ...overrides,
    });

    expect(getDocumentSavedCategory(makeDoc({ source_module: 'stop_sale' }))).toBe('stop_sales');
    expect(getDocumentSavedCategory(makeDoc({ source_module: 'revocation' }))).toBe('stop_sales');
    expect(getDocumentSavedCategory(makeDoc({ source_module: 'seizure' }))).toBe('seizures');
    expect(getDocumentSavedCategory(makeDoc({ document_category: 'notice', source_module: 'show_cause' }))).toBe('scn_memos');
    expect(getDocumentSavedCategory(makeDoc({ document_category: 'notice', source_module: 'seizure' }))).toBe('seizures');
    expect(getDocumentSavedCategory(makeDoc({ source_module: 'acts_and_orders', document_name: 'Generic Order.pdf' }))).toBe('order');
  });

  it('maps enforcement categories to the relevant tracker tabs', () => {
    expect(getEnforcementTrackerHref('stop_sales')).toBe('/officer-toolkit/supervisor-dashboard?view=tracker&tab=scorecards');
    expect(getEnforcementTrackerHref('seizures')).toBe('/officer-toolkit/supervisor-dashboard?view=tracker&tab=scorecards');
    expect(getEnforcementTrackerHref('scn_memos')).toBe('/officer-toolkit/supervisor-dashboard?view=tracker&tab=scn');
    expect(getEnforcementTrackerHref('sample')).toBeNull();
  });

  it('provides the Field Form Records view details interface', async () => {
    vi.spyOn(OfficerCloudSyncService, 'fetchAllOfficerRecords').mockResolvedValue([
      {
        id: 'rec-1',
        source: 'cloud',
        category: 'order',
        subType: 'stop_sale',
        commodity: 'fertilizer',
        title: 'FERTILIZER STOP SALE ORDER',
        referenceNumber: 'ORD-2026-001',
        entityName: 'Sri Balaji Agro Agencies',
        recordDate: '2026-11-07',
        location: 'Tiryani, Kumurambheem Asifabad',
        details: {
          observations: 'Stock board missing; contravention of FCO 1985',
          products: [
            {
              name: 'Urea 46% N',
              batchNo: 'B-998',
              manufacturer: 'IFFCO',
              quantityMt: '50 MT',
              remarks: 'Suspended pending sample analysis',
            },
          ],
        },
        synced: true,
        createdAt: '2026-11-07T10:00:00Z',
      },
    ]);

    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );
    expect(html).toBeDefined();
  });

  it('excludes Chandur and missing-mandal items when filtering by Chennur', () => {
    expect(matchesLocationFilters({ mandal: 'Chandur', district: 'Nalgonda' }, null, 'all', 'Chennur')).toBe(false);
    expect(matchesLocationFilters({ location: 'Chandur, Nizamabad' }, null, 'all', 'Chennur')).toBe(false);
    expect(matchesLocationFilters({}, 'Field Inspection', 'all', 'Chennur')).toBe(false);
    expect(matchesLocationFilters({ district: 'Mancherial' }, null, 'Mancherial', 'Chennur')).toBe(false);

    expect(matchesLocationFilters({ mandal: 'Chennur', district: 'Mancherial' }, null, 'Mancherial', 'Chennur')).toBe(true);
    expect(matchesLocationFilters({ payload: { mandal: 'Chennur (Mandal)' } }, null, 'all', 'Chennur')).toBe(true);
    expect(matchesLocationFilters({}, 'Chennur, Mancherial', 'Mancherial', 'Chennur')).toBe(true);
  });

  it('excludes Chandur and unknown-location items when filtering by Mancherial district', () => {
    expect(matchesLocationFilters({ mandal: 'Chandur' }, null, 'Mancherial', 'all')).toBe(false);
    expect(matchesLocationFilters({}, null, 'Mancherial', 'all')).toBe(false);
    expect(matchesLocationFilters({ mandal: 'Chennur' }, null, 'Mancherial', 'all')).toBe(true);
  });

  it('parses DD-MM-YYYY and YYYY-MM-DD dates accurately and filters today by calendar day', () => {
    const dmy = parseRecordsHubDate('06-12-2026');
    expect(new Date(dmy).getFullYear()).toBe(2026);
    expect(new Date(dmy).getMonth()).toBe(11);
    expect(new Date(dmy).getDate()).toBe(6);

    const ymd = parseRecordsHubDate('2026-12-06');
    expect(new Date(ymd).getFullYear()).toBe(2026);
    expect(new Date(ymd).getMonth()).toBe(11);
    expect(new Date(ymd).getDate()).toBe(6);

    const earlyMorningToday = new Date(2026, 11, 6, 4, 0, 0).getTime();
    const yesterday = new Date(2026, 11, 5, 0, 0, 0).getTime();
    const todayStart = new Date(2026, 11, 6, 0, 0, 0).getTime();
    expect(matchesQuickDateFilter(yesterday, 'today', earlyMorningToday)).toBe(false);
    expect(matchesQuickDateFilter(todayStart, 'today', earlyMorningToday)).toBe(true);
    expect(matchesQuickDateFilter(yesterday, '7days', earlyMorningToday)).toBe(true);
  });

  it('uses Enforcement title only for stop-sale and revoke records, keeping Lab Details for others', () => {
    const base: UnifiedOfficerRecord = {
      id: 'rec-title',
      source: 'cloud',
      category: 'order',
      subType: 'stop_sale',
      commodity: 'fertilizer',
      title: 'STOP SALE',
      referenceNumber: 'SS-1',
      entityName: 'Dealer',
      recordDate: '2026-12-06',
      location: 'Chennur, Mancherial',
      details: {},
      synced: true,
      createdAt: '2026-12-06T10:00:00Z',
    };

    expect(getLabOrEnforcementGroupTitle({ ...base, subType: 'stop_sale' }).title).toBe('Enforcement');
    expect(getLabOrEnforcementGroupTitle({ ...base, subType: 'stop_sale_revocation' }).title).toBe('Enforcement');
    expect(getLabOrEnforcementGroupTitle({ ...base, subType: 'revoke' }).title).toBe('Enforcement');
    expect(getLabOrEnforcementGroupTitle({ ...base, subType: 'seizure' }).title).toBe('Lab Details');
    expect(getLabOrEnforcementGroupTitle({ ...base, subType: 'show_cause' }).title).toBe('Lab Details');
    expect(getLabOrEnforcementGroupTitle({ ...base, category: 'sample', subType: 'fertilizer' }).title).toBe('Lab Details');
    expect(getLabOrEnforcementGroupTitle({ ...base, category: 'inspection', subType: 'seed' }).title).toBe('Lab Details');
  });

  it('derives missing records from non-covering-letter archived documents and excludes covering letters', () => {
    const baseDoc: OfficerDocumentArchiveRecord = {
      id: 'doc-1',
      user_id: 'officer-1',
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
      version_number: 1,
      upload_status: 'saved_to_cloud',
      content_hash: 'h1',
      metadata_json: {
        codeNo: '4284/2026-27',
        firmName: 'FR Lahoti and Sons',
        commodity: 'fertilizer',
        payload: { mandal: 'Chennur', district: 'Mancherial' },
      },
      created_at: '2026-11-12T10:00:00Z',
      updated_at: '2026-11-12T10:00:00Z',
    };

    const docs: OfficerDocumentArchiveRecord[] = [
      baseDoc,
      // Duplicate PDF for same sample code should be deduped
      { ...baseDoc, id: 'doc-2', document_name: '4284_2026-27_FormK.pdf' },
      // Covering letter must be excluded
      {
        ...baseDoc,
        id: 'doc-cov',
        document_name: 'Covering_Letter.pdf',
        source_module: 'covering_letter',
        metadata_json: { sampleProducts: [{ label: 'Urea' }], mandal: 'Chennur' },
      },
      // Stop sale order already in existingRecords (should be deduped)
      {
        ...baseDoc,
        id: 'doc-ss-1',
        document_name: 'SSN-F-2026-27.pdf',
        document_category: 'order',
        document_number: 'SSN/F/2026-27',
        source_module: 'stop_sale',
        metadata_json: { orderNumber: 'SSN/F/2026-27', firmName: 'Sri Ayyappa Traders Chennur', mandal: 'Chennur', district: 'Mancherial', commodity: 'fertilizer' },
      },
      // Second firm with same orderNumber (should be included)
      {
        ...baseDoc,
        id: 'doc-ss-2',
        document_name: 'SSN-F-2026-27.pdf',
        document_category: 'order',
        document_number: 'SSN/F/2026-27',
        source_module: 'stop_sale',
        metadata_json: { orderNumber: 'SSN/F/2026-27', firmName: 'MGC Chennur', mandal: 'Chennur', district: 'Mancherial', commodity: 'fertilizer' },
      },
    ];

    const existing: UnifiedOfficerRecord[] = [
      {
        id: 'existing-ss-1',
        source: 'cloud',
        category: 'order',
        subType: 'stop_sale',
        commodity: 'fertilizer',
        title: 'STOP SALE - FERTILIZER',
        referenceNumber: 'SSN/F/2026-27',
        entityName: 'Sri Ayyappa Traders Chennur',
        recordDate: '2026-12-05',
        location: 'Chennur, Mancherial',
        details: {},
        synced: true,
        createdAt: '2026-12-05T10:00:00Z',
      },
    ];

    const derived = deriveRecordsFromArchivedDocuments(docs, existing);
    expect(derived).toHaveLength(2);
    expect(derived.map((r) => r.referenceNumber)).toEqual(['4284/2026-27', 'SSN/F/2026-27']);
    expect(derived[1].entityName).toBe('MGC Chennur');
  });

  it('filters records accurately by division using matchesDivisionFilter', () => {
    expect(matchesDivisionFilter({ district: 'Mancherial', mandal: 'Chennur' }, null, 'Chennur', 'Mancherial')).toBe(true);
    expect(matchesDivisionFilter({ district: 'Mancherial', mandal: 'Jaipur' }, null, 'Chennur', 'Mancherial')).toBe(true);
    expect(matchesDivisionFilter({ district: 'Mancherial', mandal: 'Bheemaram' }, null, 'Chennur', 'Mancherial')).toBe(false);
    expect(matchesDivisionFilter({ district: 'Nalgonda', mandal: 'Chandur' }, null, 'Chennur', 'Mancherial')).toBe(false);
  });

  it('blocks AEO from viewing officer dropdowns and downloads data', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValueOnce({
      user: { id: 'aeo-1', email: 'aeo@telangana.gov.in' } as unknown as User,
      session: {} as unknown as Session,
      loading: false,
      authChecked: true,
      appReady: true,
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isTestUser: false,
      isDealerUser: false,
      isOfficerUser: true,
      officerProfile: {
        id: 'aeo-1',
        full_name: 'AEO Officer',
        designation: 'AEO',
        district: 'Mancherial',
        mandal: 'Chennur',
        phone: '9999999999',
        email: 'aeo@telangana.gov.in',
        role: 'officer',
        status: 'active',
        created_at: '',
        updated_at: '',
      },
      dealerId: null,
      dealerName: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      registerOfficer: vi.fn(),
      signInOfficerOtp: vi.fn(),
      verifyOfficerOtp: vi.fn(),
      refreshOfficerProfile: vi.fn(),
      signInDealer: vi.fn(),
    });

    const html = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );
    expect(html).toContain('Officer Data Access Restricted');
    expect(html).not.toContain('Filter by District');
    expect(html).not.toContain('href="/officer-toolkit/supervisor-dashboard"');
  });

  it('locks District/Division for DAO with enabled Mandal dropdown and locks all 3 dropdowns for MAO', () => {
    const maoHtml = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );
    expect(maoHtml).toContain('aria-label="Filter by District"');
    expect(maoHtml).toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by District"/);
    expect(maoHtml).toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Division"/);
    expect(maoHtml).toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Mandal"/);
    expect(maoHtml).toContain('Kumurambheem Asifabad');
    expect(maoHtml).toContain('Tiryani');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValueOnce({
      user: { id: 'dao-1', email: 'dao@telangana.gov.in' } as unknown as User,
      session: {} as unknown as Session,
      loading: false,
      authChecked: true,
      appReady: true,
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isTestUser: false,
      isDealerUser: false,
      isOfficerUser: true,
      officerProfile: {
        id: 'dao-1',
        full_name: 'DAO Officer',
        designation: 'DAO',
        district: 'Mancherial',
        division: 'Mancherial',
        mandal: '',
        phone: '9999999999',
        email: 'dao@telangana.gov.in',
        role: 'officer',
        status: 'active',
        created_at: '',
        updated_at: '',
      },
      dealerId: null,
      dealerName: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      registerOfficer: vi.fn(),
      signInOfficerOtp: vi.fn(),
      verifyOfficerOtp: vi.fn(),
      refreshOfficerProfile: vi.fn(),
      signInDealer: vi.fn(),
    });

    const daoHtml = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );
    expect(daoHtml).toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by District"/);
    expect(daoHtml).toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Division"/);
    expect(daoHtml).not.toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Mandal"/);
    expect(daoHtml).toContain('Mancherial');
    expect(daoHtml).toContain('All Mandals');
    expect(daoHtml).not.toContain('Tiryani');
  });

  it('enables district/division/mandal dropdowns for Admin users showing only locations with data', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValueOnce({
      user: { id: 'admin-1', email: 'k.vinayreddy166@gmail.com' } as unknown as User,
      session: {} as unknown as Session,
      loading: false,
      authChecked: true,
      appReady: true,
      isAdminUser: true,
      isElevatedOfficerUser: false,
      isTestUser: false,
      isDealerUser: false,
      isOfficerUser: false,
      officerProfile: null,
      dealerId: null,
      dealerName: null,
      signIn: vi.fn(),
      signOut: vi.fn(),
      registerOfficer: vi.fn(),
      signInOfficerOtp: vi.fn(),
      verifyOfficerOtp: vi.fn(),
      refreshOfficerProfile: vi.fn(),
      signInDealer: vi.fn(),
    });

    const adminHtml = renderToString(
      <MemoryRouter>
        <OfficerRecordsHub />
      </MemoryRouter>
    );
    expect(adminHtml).not.toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by District"/);
    expect(adminHtml).not.toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Division"/);
    expect(adminHtml).not.toMatch(/<select[^>]*disabled=""[^>]*aria-label="Filter by Mandal"/);
    expect(adminHtml).toContain('All Districts');
    expect(adminHtml).toContain('All Divisions');
    expect(adminHtml).toContain('All Mandals');
    expect(adminHtml).not.toContain('Adilabad');
    expect(adminHtml).not.toContain('Karimnagar');
  });

  it('recomputes all 5 storage data card metrics from filtered document subsets', () => {
    const sampleDocs: OfficerDocumentArchiveRecord[] = [
      {
        id: 'd1',
        user_id: 'o1',
        document_name: 'Chennur.pdf',
        document_category: 'order',
        document_date: '2026-12-01',
        source_module: 'stop_sale',
        object_key: 'k1',
        file_format: 'pdf',
        mime_type: 'application/pdf',
        original_size: 2000,
        stored_size: 1000,
        compression_status: 'compressed',
        content_hash: 'h1',
        upload_status: 'saved_to_cloud',
        version_number: 1,
        metadata_json: { district: 'Mancherial', mandal: 'Chennur' },
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      {
        id: 'd2',
        user_id: 'o2',
        document_name: 'Tiryani_Pending.docx',
        document_category: 'inspection',
        document_date: '2026-12-02',
        source_module: 'inspection',
        object_key: 'k2',
        file_format: 'docx',
        mime_type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        original_size: 3000,
        stored_size: 3000,
        compression_status: 'uncompressed',
        content_hash: 'h2',
        upload_status: 'pending_retry',
        version_number: 1,
        metadata_json: { district: 'Kumurambheem Asifabad', mandal: 'Tiryani' },
        created_at: '2026-12-02T00:00:00Z',
        updated_at: '2026-12-02T00:00:00Z',
      },
      {
        id: 'd3',
        user_id: 'o2',
        document_name: 'Tiryani_Failed.pdf',
        document_category: 'sample',
        document_date: '2026-12-03',
        source_module: 'fertilizer_statutory',
        object_key: 'k3',
        file_format: 'pdf',
        mime_type: 'application/pdf',
        original_size: 1500,
        stored_size: 1500,
        compression_status: 'failed',
        content_hash: 'h3',
        upload_status: 'upload_failed',
        version_number: 1,
        metadata_json: { district: 'Kumurambheem Asifabad', mandal: 'Tiryani' },
        created_at: '2026-12-03T00:00:00Z',
        updated_at: '2026-12-03T00:00:00Z',
      },
    ];

    const allStats = computeStorageOverviewFromDocuments(sampleDocs);
    expect(allStats.totalDocuments).toBe(3);
    expect(allStats.successfullyUploaded).toBe(1);
    expect(allStats.pendingUploads).toBe(1);
    expect(allStats.failedUploads).toBe(1);
    expect(allStats.totalStoredBytes).toBe(5500);

    const mancherialOnly = sampleDocs.filter((d) =>
      matchesLocationFilters(d.metadata_json, null, 'Mancherial', 'all')
    );
    const filteredStats = computeStorageOverviewFromDocuments(mancherialOnly);
    expect(filteredStats.totalDocuments).toBe(1);
    expect(filteredStats.successfullyUploaded).toBe(1);
    expect(filteredStats.pendingUploads).toBe(0);
    expect(filteredStats.failedUploads).toBe(0);
    expect(filteredStats.totalStoredBytes).toBe(1000);
  });

  it('normalizes Sirkonda and Sirikonda in Nizamabad across location extraction and filters', () => {
    expect(getLocationCandidates({ district: 'Nizamabad', mandal: 'Sirkonda' }, null).mandals).toEqual(['Sirikonda']);
    expect(matchesLocationFilters({ district: 'Nizamabad', mandal: 'Sirkonda' }, null, 'Nizamabad', 'Sirikonda')).toBe(true);
    expect(matchesLocationFilters({ district: 'Nizamabad', mandal: 'Sirikonda' }, null, 'Nizamabad', 'Sirkonda')).toBe(true);
    expect(matchesDivisionFilter({ district: 'Nizamabad', mandal: 'Sirkonda' }, null, 'Nizamabad Rural', 'Nizamabad')).toBe(true);
  });
});

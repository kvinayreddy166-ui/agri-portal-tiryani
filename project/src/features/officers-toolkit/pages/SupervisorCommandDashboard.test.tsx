import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import { SupervisorCommandDashboard } from './SupervisorCommandDashboard';
import * as AuthContextModule from '../../../shared/context/AuthContext';
import * as LanguageContextModule from '../../../shared/context/LanguageContext';
import { OfficerDocumentArchiveService } from '../services/officerDocumentArchiveService';
import { OfficerCloudSyncService } from '../services/officerCloudSyncService';
import { EnforcementTrackerService } from '../services/enforcementTrackerService';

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
  isElevatedOfficerUser: vi.fn(() => false),
  isTestUser: vi.fn(() => false),
  isDealerUser: vi.fn(() => false),
  isOfficerUser: vi.fn(() => true),
}));

function makeAuthState(
  overrides: Partial<ReturnType<typeof AuthContextModule.useAuth>>
): ReturnType<typeof AuthContextModule.useAuth> {
  return {
    user: { id: 'officer-1', email: 'officer@telangana.gov.in' } as unknown as User,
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
      id: 'officer-1',
      full_name: 'Test Officer',
      designation: 'MAO',
      district: 'Mancherial',
      division: 'Chennur',
      mandal: 'Chennur',
      phone: '9999999999',
      email: 'officer@telangana.gov.in',
      role: 'officer' as const,
      status: 'active' as const,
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
    ...overrides,
  };
}

describe('SupervisorCommandDashboard designation access & location filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    vi.spyOn(LanguageContextModule, 'useLanguage').mockReturnValue({
      language: 'en',
      isTelugu: false,
      toggleLanguage: vi.fn(),
      t: (en: string) => en,
    });

    vi.spyOn(OfficerCloudSyncService, 'fetchAllOfficerRecords').mockResolvedValue([]);
    vi.spyOn(OfficerDocumentArchiveService, 'fetchOfficerDocuments').mockResolvedValue([]);
    vi.spyOn(EnforcementTrackerService, 'fetchAll').mockResolvedValue({
      cases: [],
      orders: [],
      inspections: [],
      samples: [],
    });
  });

  it('blocks AEO users from accessing Officer Command Center at all', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(
      makeAuthState({
        officerProfile: {
          id: 'aeo-1',
          full_name: 'AEO User',
          designation: 'AEO',
          district: 'Mancherial',
          division: 'Chennur',
          mandal: 'Chennur',
          phone: '9999999999',
          email: 'aeo@telangana.gov.in',
          role: 'officer',
          status: 'active',
          created_at: '',
          updated_at: '',
        },
      })
    );

    const html = renderToString(
      <MemoryRouter>
        <SupervisorCommandDashboard />
      </MemoryRouter>
    );
    expect(html).toContain('Access Restricted');
    expect(html).not.toContain('aria-label="Filter by district"');
    expect(html).not.toContain('Backfill Missing Records');
  });

  it('locks District, Division, and Mandal dropdowns for MAO to assigned mandal', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(
      makeAuthState({
        officerProfile: {
          id: 'mao-1',
          full_name: 'MAO Chennur',
          designation: 'MAO',
          district: 'Mancherial',
          division: 'Chennur',
          mandal: 'Chennur',
          phone: '9999999999',
          email: 'mao@telangana.gov.in',
          role: 'officer',
          status: 'active',
          created_at: '',
          updated_at: '',
        },
      })
    );

    const html = renderToString(
      <MemoryRouter>
        <SupervisorCommandDashboard />
      </MemoryRouter>
    );
    expect(html).toMatch(/<select[^>]*aria-label="Filter by district"[^>]*disabled=""/);
    expect(html).toMatch(/<select[^>]*aria-label="Filter by division"[^>]*disabled=""/);
    expect(html).toMatch(/<select[^>]*aria-label="Filter by mandal"[^>]*disabled=""/);
    expect(html).toContain('Chennur');
    expect(html).not.toContain('Backfill Missing Records');
  });

  it('locks District & Division for DAO/ADA while enabling Mandal selection within district', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(
      makeAuthState({
        officerProfile: {
          id: 'dao-1',
          full_name: 'DAO Mancherial',
          designation: 'DAO',
          district: 'Mancherial',
          division: 'Mancherial',
          mandal: 'District HQ',
          phone: '9999999999',
          email: 'dao@telangana.gov.in',
          role: 'officer',
          status: 'active',
          created_at: '',
          updated_at: '',
        },
      })
    );

    const html = renderToString(
      <MemoryRouter>
        <SupervisorCommandDashboard />
      </MemoryRouter>
    );
    expect(html).toMatch(/<select[^>]*aria-label="Filter by district"[^>]*disabled=""/);
    expect(html).toMatch(/<select[^>]*aria-label="Filter by division"[^>]*disabled=""/);
    expect(html).not.toMatch(/<select[^>]*aria-label="Filter by mandal"[^>]*disabled=""/);
    expect(html).toContain('Mancherial');
    expect(html).toContain('All Mandals');
    expect(html).not.toContain('Bellampally');
    expect(html).not.toContain('Tiryani');
  });

  it('enables data-backed district/division/mandal dropdowns for Admin and Elevated Officer', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(
      makeAuthState({
        isAdminUser: false,
        isElevatedOfficerUser: true,
        user: { id: 'elevated-1', email: 'agofficetiryani@gmail.com' } as unknown as User,
      })
    );

    const elevatedHtml = renderToString(
      <MemoryRouter>
        <SupervisorCommandDashboard />
      </MemoryRouter>
    );
    expect(elevatedHtml).not.toMatch(/<select[^>]*aria-label="Filter by district"[^>]*disabled=""/);
    expect(elevatedHtml).not.toMatch(/<select[^>]*aria-label="Filter by division"[^>]*disabled=""/);
    expect(elevatedHtml).not.toMatch(/<select[^>]*aria-label="Filter by mandal"[^>]*disabled=""/);
    expect(elevatedHtml).toContain('All Districts');
    expect(elevatedHtml).not.toContain('Adilabad');
    expect(elevatedHtml).not.toContain('Karimnagar');
    expect(elevatedHtml).not.toContain('Backfill Missing Records');

    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue(
      makeAuthState({
        isAdminUser: true,
        isElevatedOfficerUser: false,
        user: { id: 'admin-1', email: 'k.vinayreddy166@gmail.com' } as unknown as User,
        officerProfile: null,
      })
    );

    const adminHtml = renderToString(
      <MemoryRouter>
        <SupervisorCommandDashboard />
      </MemoryRouter>
    );
    expect(adminHtml).not.toMatch(/<select[^>]*aria-label="Filter by district"[^>]*disabled=""/);
    expect(adminHtml).not.toMatch(/<select[^>]*aria-label="Filter by division"[^>]*disabled=""/);
    expect(adminHtml).not.toMatch(/<select[^>]*aria-label="Filter by mandal"[^>]*disabled=""/);
    expect(adminHtml).toContain('Backfill Missing Records');
  });
});

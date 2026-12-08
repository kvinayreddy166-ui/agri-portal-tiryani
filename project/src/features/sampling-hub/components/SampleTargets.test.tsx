import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { Session, User } from '@supabase/supabase-js';
import { SampleTargetsModal, parseTargetCodeInput } from './SampleTargetsModal';
import { SampleTargetSelect } from './SampleTargetSelect';
import * as AuthContextModule from '../../../shared/context/AuthContext';
import * as LanguageContextModule from '../../../shared/context/LanguageContext';
import * as SampleTargetsHook from '../../../shared/hooks/useSampleTargets';
import { currentFinancialYear } from '../../../shared/utils/financialYear';

vi.mock('../../../shared/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  },
  isAdmin: vi.fn(() => false),
  isElevatedOfficerUser: vi.fn(() => false),
  isTestUser: vi.fn(() => false),
  isDealerUser: vi.fn(() => false),
  isOfficerUser: vi.fn(() => true),
}));

describe('SampleTargetsModal & SampleTargetSelect', () => {
  const fy = currentFinancialYear();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(LanguageContextModule, 'useLanguage').mockReturnValue({
      language: 'en',
      isTelugu: false,
      toggleLanguage: vi.fn(),
      t: (en: string) => en,
    });
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'officer-1', email: 'mao@telangana.gov.in' } as unknown as User,
      session: {} as unknown as Session,
      loading: false,
      authChecked: true,
      appReady: true,
      isAdminUser: false,
      isElevatedOfficerUser: false,
      isTestUser: false,
      isDealerUser: false,
      isOfficerUser: true,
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
  });

  it('parses newline, comma, and semicolon separated target codes without duplicates', () => {
    expect(parseTargetCodeInput('C-01, C-02\nC-01; C-03 , ')).toEqual(['C-01', 'C-02', 'C-03']);
  });

  it('renders modern SampleTargetsModal controls, summary counters, and code registry when open', () => {
    vi.spyOn(SampleTargetsHook, 'useSampleTargets').mockReturnValue({
      targets: [
        {
          id: 't1',
          code_number: 'F-101',
          financial_year: fy,
          commodity: 'fertilizer',
          created_at: '2026-06-01T00:00:00Z',
          created_by: 'officer-1',
          created_by_name: 'Officer',
        },
        {
          id: 't2',
          code_number: 'S-201',
          financial_year: fy,
          commodity: 'seed',
          created_at: '2026-06-01T00:00:00Z',
          created_by: 'officer-1',
          created_by_name: 'Officer',
        },
      ],
      loading: false,
      refresh: vi.fn(),
    });

    const html = renderToString(<SampleTargetsModal open={true} onClose={vi.fn()} />);
    expect(html).toContain('Sample Code Targets');
    expect(html).toContain('Allocated');
    expect(html).toContain('Drawn');
    expect(html).toContain('Remaining');
    expect(html).toContain('F-101');
    expect(html).toContain('Available');
    expect(html).toContain('Filter codes');

    expect(renderToString(<SampleTargetsModal open={false} onClose={vi.fn()} />)).toBe('');
  });

  it('renders SampleTargetSelect with FY-scoped count and sorted codes', () => {
    const html = renderToString(
      <SampleTargetSelect
        targets={[
          {
            id: 't1',
            code_number: 'S-02',
            financial_year: fy,
            commodity: 'seed',
            created_at: '2026-06-01T00:00:00Z',
            created_by: 'officer-1',
            created_by_name: 'Officer',
          },
          {
            id: 't2',
            code_number: 'S-01',
            financial_year: fy,
            commodity: 'seed',
            created_at: '2026-06-01T00:00:00Z',
            created_by: 'officer-1',
            created_by_name: 'Officer',
          },
        ]}
        onPick={vi.fn()}
        label="Quick-pick Target Code"
      />
    );
    expect(html).toContain('Quick-pick Target Code');
    expect(html).toContain(`2 codes · FY ${fy}`);
    expect(html.indexOf('S-01')).toBeLessThan(html.indexOf('S-02'));
  });
});

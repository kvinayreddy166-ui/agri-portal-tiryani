import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { Session, User } from '@supabase/supabase-js';
import { FormsLibrary, FormActionMenu } from './FormsLibrary';
import * as AuthContextModule from '../../../shared/context/AuthContext';
import * as LanguageContextModule from '../../../shared/context/LanguageContext';

vi.mock('../../../shared/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    })),
  },
  isAdmin: vi.fn(() => false),
  isElevatedOfficerUser: vi.fn(() => false),
  isTestUser: vi.fn(() => false),
  isDealerUser: vi.fn(() => false),
  isOfficerUser: vi.fn(() => false),
}));

describe('FormsLibrary action menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(LanguageContextModule, 'useLanguage').mockReturnValue({
      language: 'en',
      isTelugu: false,
      toggleLanguage: vi.fn(),
      t: (en: string) => en,
    });
  });

  it('does not expose admin upload button for non-admin users', () => {
    vi.spyOn(AuthContextModule, 'useAuth').mockReturnValue({
      user: { id: 'u1', email: 'officer@telangana.gov.in' } as unknown as User,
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

    const html = renderToString(<FormsLibrary />);
    expect(html).toBeDefined();
    expect(html).not.toContain('aria-label="Actions"');
    expect(html).not.toContain('role="menu"');
  });

  it('renders Edit and Delete options only inside the three-dots Actions dropdown menu', () => {
    const t = (en: string) => en;
    const closedHtml = renderToString(
      <FormActionMenu
        isOpen={false}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        t={t}
      />
    );
    expect(closedHtml).toContain('aria-label="Actions"');
    expect(closedHtml).toContain('aria-haspopup="menu"');
    expect(closedHtml).toContain('aria-expanded="false"');
    expect(closedHtml).not.toContain('role="menu"');
    expect(closedHtml).not.toContain('Edit');
    expect(closedHtml).not.toContain('Delete');

    const openHtml = renderToString(
      <FormActionMenu
        isOpen={true}
        onToggle={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        t={t}
      />
    );
    expect(openHtml).toContain('aria-expanded="true"');
    expect(openHtml).toContain('role="menu"');
    expect(openHtml).toContain('role="menuitem"');
    expect(openHtml).toContain('Edit');
    expect(openHtml).toContain('Delete');
  });
});

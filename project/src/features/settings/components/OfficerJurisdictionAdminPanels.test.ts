import { describe, it, expect } from 'vitest';
import { findDuplicateOfficerGroups, type OfficerAdminRow } from './OfficerJurisdictionAdminPanels';

const makeOfficer = (overrides: Partial<OfficerAdminRow>): OfficerAdminRow => ({
  id: 'id-1',
  full_name: 'Officer A',
  designation: 'MAO',
  district: 'Kumurambheem Asifabad',
  mandal: 'Tiryani',
  division: 'Asifabad',
  assigned_cluster: '',
  phone: '9999999999',
  email: 'a@telangana.gov.in',
  role: 'officer',
  status: 'active',
  created_at: '2026-12-06T00:00:00Z',
  ...overrides,
});

describe('findDuplicateOfficerGroups', () => {
  it('flags duplicate active/pending MAOs in the same mandal while allowing distinct AEO clusters', () => {
    const officers: OfficerAdminRow[] = [
      makeOfficer({ id: 'mao-1', full_name: 'MAO 1', designation: 'MAO', mandal: 'Tiryani' }),
      makeOfficer({ id: 'mao-2', full_name: 'MAO 2', designation: 'MAO', mandal: 'Tiryani', status: 'pending' }),
      makeOfficer({ id: 'aeo-1', full_name: 'AEO 1', designation: 'AEO', mandal: 'Tiryani', assigned_cluster: 'Chintepalli' }),
      makeOfficer({ id: 'aeo-2', full_name: 'AEO 2', designation: 'AEO', mandal: 'Tiryani', assigned_cluster: 'Manikyapur' }),
      // Inactive MAO must not trigger a duplicate conflict
      makeOfficer({ id: 'mao-old', full_name: 'MAO Old', designation: 'MAO', mandal: 'Tiryani', status: 'inactive' }),
    ];

    const groups = findDuplicateOfficerGroups(officers);
    expect(groups).toHaveLength(1);
    expect(groups[0].officers.map((o) => o.id)).toEqual(['mao-1', 'mao-2']);
  });

  it('flags duplicate active AEOs assigned to the exact same cluster', () => {
    const officers: OfficerAdminRow[] = [
      makeOfficer({ id: 'aeo-1', designation: 'AEO', mandal: 'Tiryani', assigned_cluster: 'Chintepalli' }),
      makeOfficer({ id: 'aeo-2', designation: 'AEO', mandal: 'Tiryani', assigned_cluster: 'chintepalli ' }),
    ];

    const groups = findDuplicateOfficerGroups(officers);
    expect(groups).toHaveLength(1);
    expect(groups[0].officers).toHaveLength(2);
  });
});

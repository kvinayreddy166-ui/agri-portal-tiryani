import { describe, expect, it } from 'vitest';
import {
  TELANGANA_DISTRICTS,
  getDistrictFilterVariants,
  getDivisionsForDistrict,
  getMandalsForDistrict,
  normalizeDistrictName,
  resolveDistrictForMandal,
} from './telanganaDistrictMandalData';
import {
  OFFICER_DISTRICTS,
  OFFICER_DISTRICT_TO_MANDAL_KEY,
} from '../../features/auth/lib/officerProfileForm';
import { normalizeTelanganaDistrict } from '../../features/auth/lib/officerInspectorDefaults';

describe('Hanamkonda district name correction', () => {
  it('uses Hanamkonda without duplicates in master and officer registration lists', () => {
    expect(TELANGANA_DISTRICTS).toContain('Hanamkonda');
    expect(TELANGANA_DISTRICTS).not.toContain('Hanumakonda');
    expect(TELANGANA_DISTRICTS.filter((d) => d === 'Hanamkonda')).toHaveLength(1);

    expect(OFFICER_DISTRICTS).toContain('Hanamkonda');
    expect(OFFICER_DISTRICTS).not.toContain('Hanumakonda');
    expect(OFFICER_DISTRICTS).not.toContain('Hanamukonda');
    expect(OFFICER_DISTRICTS.filter((d) => d === 'Hanamkonda')).toHaveLength(1);
  });

  it('normalizes legacy spelling variants to Hanamkonda while preserving filter variants', () => {
    for (const variant of ['Hanamkonda', 'Hanumakonda', 'Hanamakonda', 'Hanamukonda']) {
      expect(normalizeDistrictName(variant)).toBe('Hanamkonda');
      expect(normalizeTelanganaDistrict(variant)).toBe('Hanamkonda');
      expect(OFFICER_DISTRICT_TO_MANDAL_KEY[variant]).toBe('Hanamkonda');
    }

    const filterVariants = getDistrictFilterVariants('Hanamkonda');
    expect(filterVariants).toEqual(
      expect.arrayContaining(['Hanamkonda', 'Hanumakonda', 'Hanamakonda', 'Hanamukonda'])
    );
  });

  it('resolves mandals, divisions, and mandal-to-district lookups for Hanamkonda', () => {
    const mandals = getMandalsForDistrict('Hanamkonda');
    expect(mandals.length).toBeGreaterThan(0);
    expect(mandals).toEqual(getMandalsForDistrict('Hanumakonda'));
    expect(new Set(mandals).size).toBe(mandals.length);

    expect(getDivisionsForDistrict('Hanamkonda')).toEqual(['Hanamkonda', 'Parkal']);
    expect(getDivisionsForDistrict('Hanumakonda')).toEqual(['Hanamkonda', 'Parkal']);
    expect(resolveDistrictForMandal('Kazipet')).toBe('Hanamkonda');
  });
});

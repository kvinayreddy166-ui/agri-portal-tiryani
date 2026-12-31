import { describe, expect, it } from 'vitest';
import { FERTILIZER_WHOLESALERS } from '../data/fertilizerWholesalersData';
import {
  getWholesalersForScope,
  resolveWholesalerDistrict,
  searchWholesalers,
} from './WholesalerSearchInput';

describe('WholesalerSearchInput helpers', () => {
  it('loads all 914 wholesalers across 33 Telangana districts', () => {
    expect(FERTILIZER_WHOLESALERS).toHaveLength(914);
    const districts = new Set(FERTILIZER_WHOLESALERS.map((w) => w.district));
    expect(districts.size).toBe(33);
    for (const row of FERTILIZER_WHOLESALERS) {
      expect(row.district.length).toBeGreaterThan(0);
      expect(row.wsName.length).toBeGreaterThan(0);
      expect(row.id.length).toBeGreaterThan(0);
    }
  });

  it('resolves district spelling variants to canonical names', () => {
    expect(resolveWholesalerDistrict('Komaram Bheem Asifabad')).toBe('Kumurambheem Asifabad');
    expect(resolveWholesalerDistrict('Kumrambheem Asifabad')).toBe('Kumurambheem Asifabad');
    expect(resolveWholesalerDistrict('Jagitial')).toBe('Jagtial');
    expect(resolveWholesalerDistrict('Jangoan')).toBe('Jangaon');
    expect(resolveWholesalerDistrict('Rangareddy')).toBe('Ranga Reddy');
    expect(resolveWholesalerDistrict('Bhadradri')).toBe('Bhadradri Kothagudem');
    expect(resolveWholesalerDistrict('Medchal')).toBe('Medchal–Malkajgiri');
    expect(resolveWholesalerDistrict('Yadadri')).toBe('Yadadri Bhuvanagiri');
  });

  it('scopes officers to their own district and admins to all districts', () => {
    const adminPool = getWholesalersForScope(true, 'Adilabad');
    expect(adminPool).toHaveLength(914);

    const kmbPool = getWholesalersForScope(false, 'Kumurambheem Asifabad');
    expect(kmbPool.length).toBe(27);
    expect(kmbPool.every((w) => w.district === 'Kumurambheem Asifabad')).toBe(true);

    const adbPool = getWholesalersForScope(false, 'Adilabad');
    expect(adbPool.length).toBe(31);
    expect(adbPool.every((w) => w.district === 'Adilabad')).toBe(true);
  });

  it('searches by both dealer name and ID, ranking exact ID first', () => {
    const pool = getWholesalersForScope(false, 'Adilabad');

    const byId = searchWholesalers('390647', pool);
    expect(byId[0]?.wsName).toBe('Agros Raithu Seva Kendram');
    expect(byId[0]?.id).toBe('390647');

    const byName = searchWholesalers('Avanthi', pool);
    expect(byName.length).toBeGreaterThanOrEqual(1);
    expect(byName[0]?.wsName).toBe('Avanthi Marketing & Supply Chain');
  });
});

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_BAGS_PER_MT,
  UREA_BAGS_PER_MT,
  bagsPerMt,
  bagsToMt,
  formatBags,
  formatFertilizerDual,
  formatMt,
  mtToBags,
} from './fertilizerUnits';

describe('fertilizerUnits', () => {
  it('uses 45 kg bags for Urea and 50 kg bags for other products', () => {
    expect(bagsPerMt('Urea')).toBe(UREA_BAGS_PER_MT);
    expect(bagsPerMt('  urea  ')).toBe(UREA_BAGS_PER_MT);
    expect(bagsPerMt('DAP')).toBe(DEFAULT_BAGS_PER_MT);
    expect(bagsPerMt('20-20-0-13')).toBe(DEFAULT_BAGS_PER_MT);
  });

  it('converts MT to bags and back accurately', () => {
    expect(Math.round(mtToBags(1, 'Urea'))).toBe(22);
    expect(mtToBags(2.5, 'DAP')).toBe(50);
    expect(bagsToMt(50, 'DAP')).toBeCloseTo(2.5, 6);
    expect(bagsToMt(UREA_BAGS_PER_MT, 'Urea')).toBeCloseTo(1, 6);
    expect(mtToBags(Number.NaN, 'Urea')).toBe(0);
    expect(bagsToMt(Number.NaN, 'DAP')).toBe(0);
  });

  it('formats MT, bags, and dual display strings cleanly', () => {
    expect(formatMt(1.5)).toBe('1.5');
    expect(formatMt(2.0)).toBe('2');
    expect(formatMt(1.23456)).toBe('1.235');
    expect(formatBags(22.2)).toBe('22');
    expect(formatBags(22.7)).toBe('23');
    expect(formatFertilizerDual(1, 'DAP')).toBe('1 MT / 20 Bags');
    expect(formatFertilizerDual(1, 'Urea')).toBe('1 MT / 22 Bags');
  });
});

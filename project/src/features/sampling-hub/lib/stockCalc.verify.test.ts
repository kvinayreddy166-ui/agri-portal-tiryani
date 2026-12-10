import { describe, it, expect } from 'vitest';
import { calculateStockAfterSampling, getStockCalculationBreakdown } from './statutoryPesticidePdf';

describe('Point 12 stock calculation', () => {
  it('50 × 120 gms -> 47 × 120 gms', () => {
    expect(calculateStockAfterSampling('50 × 120 gms', '120 gms')).toBe('47 × 120 gms');
  });
  it('50 * (120 ml) -> 47 × 120 ml', () => {
    expect(calculateStockAfterSampling('50 * (120 ml)', '120 ml')).toBe('47 × 120 ml');
  });
  it('1000 gms - 120 gms x3 -> 640 gms', () => {
    expect(calculateStockAfterSampling('1000 gms', '120 gms')).toBe('640 gms');
  });
  it('1 kg - 120 gms x3 -> 640 gms', () => {
    expect(calculateStockAfterSampling('1 kg', '120 gms')).toBe('640 gms');
  });
  it('0.4 kg - 20 gms x3 -> 340 gms', () => {
    expect(calculateStockAfterSampling('0.4 kg', '20 gms')).toBe('340 gms');
  });
  it('5 litres - 750 ml x3 -> 2.75 litres', () => {
    expect(calculateStockAfterSampling('5 litres', '750 ml')).toBe('2.75 litres');
  });
  it('15 litres - 750 ml x3 -> 12.75 litres', () => {
    expect(calculateStockAfterSampling('15 litres', '750 ml')).toBe('12.75 litres');
  });
  it('50 bottles - 1 bottle x3 -> 47 bottles', () => {
    expect(calculateStockAfterSampling('50 bottles', '1 bottle')).toBe('47 bottles');
  });
  it('68 bottles legacy -> 65 bottles', () => {
    expect(calculateStockAfterSampling('68 bottles', '120 gms')).toBe('65 bottles');
  });
  it('1000 with sample 1000*3 -> no double multiply', () => {
    const r = calculateStockAfterSampling('1000 gms', '1000*3');
    expect(r).toBe('Error: Insufficient stock for sampling');
  });
  it('50 nos x 120 gms -> 47 × 120 gms', () => {
    expect(calculateStockAfterSampling('50 nos x 120 gms', '120 gms')).toBe('47 × 120 gms');
  });
  it('50 packets of 120 gms -> 47 × 120 gms', () => {
    expect(calculateStockAfterSampling('50 packets of 120 gms', '120 gms')).toBe('47 × 120 gms');
  });
  it('approx 1000 gms stock -> 640 gms', () => {
    expect(calculateStockAfterSampling('approx 1000 gms', '120 gms')).toBe('640 gms');
  });
  it('1/2 kg stock - 100 gms x3 -> 200 gms', () => {
    expect(calculateStockAfterSampling('1/2 kg', '100 gms')).toBe('200 gms');
  });
  it('prefix multiplier 3 x 120 gms -> 640 gms', () => {
    expect(calculateStockAfterSampling('1000 gms', '3 x 120 gms')).toBe('640 gms');
  });
  it('50 pkts x 120 ml -> 47 × 120 ml', () => {
    expect(calculateStockAfterSampling('50 pkts x 120 ml', '120 ml')).toBe('47 × 120 ml');
  });
  it('50 boxes x 100 g -> 47 × 100 g', () => {
    expect(calculateStockAfterSampling('50 boxes x 100 g', '100 g')).toBe('47 × 100 g');
  });
  it('120 gms @ 3 -> 640 gms (no double multiply)', () => {
    expect(calculateStockAfterSampling('1000 gms', '120 gms @ 3')).toBe('640 gms');
  });
  it('3 @ 120 gms prefix -> 640 gms', () => {
    expect(calculateStockAfterSampling('1000 gms', '3 @ 120 gms')).toBe('640 gms');
  });
  it('50 @ 120 gms stock -> 47 × 120 gms', () => {
    expect(calculateStockAfterSampling('50 @ 120 gms', '120 gms')).toBe('47 × 120 gms');
  });
  it('25 bottles of each 250 g -> 22 × 250 g', () => {
    expect(calculateStockAfterSampling('25 bottles of each 250 g', '250 g')).toBe('22 × 250 g');
  });
  it('25 bottles of 250 g each -> 22 × 250 g', () => {
    expect(calculateStockAfterSampling('25 bottles of 250 g each', '250 g')).toBe('22 × 250 g');
  });
  it('25 bottles each 250 gms -> 22 × 250 gms', () => {
    expect(calculateStockAfterSampling('25 bottles each 250 gms', '250 gms')).toBe('22 × 250 gms');
  });
  it('25 (250 ml) -> 22 × 250 ml', () => {
    expect(calculateStockAfterSampling('25 (250 ml)', '250 ml')).toBe('22 × 250 ml');
  });
  it('25/ 250ml -> 22 × 250 ml', () => {
    expect(calculateStockAfterSampling('25/ 250ml', '250 ml')).toBe('22 × 250 ml');
  });
  it('25/ (250ml) -> 22 × 250 ml', () => {
    expect(calculateStockAfterSampling('25/ (250ml)', '250 ml')).toBe('22 × 250 ml');
  });
  it('250 ml * 19 stock, 250 ml * 3 sample -> 250 ml × 16', () => {
    expect(calculateStockAfterSampling('250 ml * 19', '250 ml * 3')).toBe('250 ml × 16');
  });
  it('250ml * 19 stock, 250ml sample -> 250ml × 16', () => {
    expect(calculateStockAfterSampling('250ml * 19', '250ml')).toBe('250 ml × 16');
  });
  it('120 gms x 50 stock -> 120 gms × 47', () => {
    expect(calculateStockAfterSampling('120 gms x 50', '120 gms')).toBe('120 gms × 47');
  });
  it('breakdown shows litres equivalent for reversed pack-count balance', () => {
    const b = getStockCalculationBreakdown('250 ml * 19', '250 ml * 3');
    expect(b.balanceStock).toBe('250 ml × 16');
    expect(b.balanceStockInfo).toBe('4 litres');
  });
  it('1/2 kg still parses as fraction', () => {
    expect(calculateStockAfterSampling('1/2 kg', '100 gms')).toBe('200 gms');
  });
  it('breakdown shows kg equivalent for gms balance', () => {
    const b = getStockCalculationBreakdown('1000 gms', '120 gms');
    expect(b.balanceStock).toBe('640 gms');
    expect(b.balanceStockInfo).toBe('0.64 kg');
  });
  it('breakdown shows litres equivalent for ml balance', () => {
    const b = getStockCalculationBreakdown('15000 ml', '750 ml');
    expect(b.balanceStock).toBe('12750 ml');
    expect(b.balanceStockInfo).toBe('12.75 litres');
  });
  it('breakdown shows kg equivalent for count-pack balance', () => {
    const b = getStockCalculationBreakdown('50 x 120 gms', '120 gms');
    expect(b.balanceStock).toBe('47 × 120 gms');
    expect(b.balanceStockInfo).toBe('5.64 kg');
  });
  it('breakdown skips equivalent when already in kg', () => {
    const b = getStockCalculationBreakdown('5 kg', '1 kg');
    expect(b.balanceStockInfo).toBeUndefined();
  });
});

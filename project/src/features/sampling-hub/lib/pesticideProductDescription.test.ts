import { describe, it, expect } from 'vitest';
import { buildPesticideProductDescription } from './pesticideProductDescription';

describe('buildPesticideProductDescription', () => {
  it('removes full formulation duplicate when already in trade name', () => {
    const result = buildPesticideProductDescription('Pretichlor 50% EC', '50% EC', 'EC');
    expect(result).toBe('Pretichlor 50% EC');
  });

  it('combines trade name with active ingredient and formulation', () => {
    const result = buildPesticideProductDescription('Pretichlor', 'Chlorpyrifos 50%', 'EC');
    expect(result).toBe('Pretichlor Chlorpyrifos 50% EC');
  });

  it('handles partial formulation in active ingredient', () => {
    const result = buildPesticideProductDescription('Pretichlor 50% EC', 'Chlorpyrifos 50% EC', 'EC');
    // Current behavior: removes duplicates but maintains order
    // Expected: "Pretichlor 50% EC Chlorpyrifros" (50% EC deduplicated from active ingredient)
    expect(result).toBe('Pretichlor 50% EC Chlorpyrifos');
  });

  it('handles percentage repeated across fields', () => {
    const result = buildPesticideProductDescription('Pretichlor 50%', 'Chlorpyrifos 50%', 'EC');
    expect(result).toBe('Pretichlor 50% Chlorpyrifos EC');
  });

  it('handles formulation selected separately and also typed manually', () => {
    const result = buildPesticideProductDescription('ABC 20 EC', '20 EC', 'EC');
    expect(result).toBe('ABC 20 EC');
  });

  it('combines different active ingredient with trade name', () => {
    const result = buildPesticideProductDescription('ABC', 'Imidacloprid 17.8%', 'SL');
    expect(result).toBe('ABC Imidacloprid 17.8% SL');
  });

  it('handles trade name with percentage and formulation', () => {
    const result = buildPesticideProductDescription('ABC 50% WG', '50%', 'WG');
    expect(result).toBe('ABC 50% WG');
  });

  it('handles trade name without formulation in active ingredient', () => {
    const result = buildPesticideProductDescription('ABC', 'Chlorpyrifos', 'EC');
    expect(result).toBe('ABC Chlorpyrifos EC');
  });

  it('handles trade name as just formulation', () => {
    const result = buildPesticideProductDescription('ABC EC', 'EC', 'EC');
    expect(result).toBe('ABC EC');
  });

  it('handles empty fields', () => {
    expect(buildPesticideProductDescription('', '', '')).toBe('');
    expect(buildPesticideProductDescription('ABC', '', '')).toBe('ABC');
    expect(buildPesticideProductDescription('', 'Chlorpyrifos 50%', '')).toBe('Chlorpyrifos 50%');
    expect(buildPesticideProductDescription('', '', 'EC')).toBe('EC');
  });

  it('preserves original capitalization', () => {
    const result = buildPesticideProductDescription('Pretichlor', 'chlorpyrifos 50%', 'EC');
    expect(result).toBe('Pretichlor chlorpyrifos 50% EC');
  });

  it('normalizes spaces without removing meaningful ones', () => {
    const result = buildPesticideProductDescription('Pretichlor  50%  EC', '50% EC', 'EC');
    expect(result).toBe('Pretichlor 50% EC');
  });

  it('handles different formulation codes', () => {
    expect(buildPesticideProductDescription('ABC 50% SC', '50% SC', 'SC')).toBe('ABC 50% SC');
    expect(buildPesticideProductDescription('ABC 50% SL', '50% SL', 'SL')).toBe('ABC 50% SL');
    expect(buildPesticideProductDescription('ABC 50% WG', '50% WG', 'WG')).toBe('ABC 50% WG');
    expect(buildPesticideProductDescription('ABC 50% WP', '50% WP', 'WP')).toBe('ABC 50% WP');
  });

  it('does not remove EC from chemical name that contains those letters', () => {
    const result = buildPesticideProductDescription('Acephate', '50% EC', 'EC');
    expect(result).toBe('Acephate 50% EC');
  });

  it('handles combination products with + separator', () => {
    const result = buildPesticideProductDescription('Fipronil 18.5% + Acephate 22%', 'Fipronil 18.5% + Acephate 22%', 'GR');
    expect(result).toBe('Fipronil 18.5% + Acephate 22% GR');
  });

  // Test cases for deduplication only (not % formatting - that's done in statutoryPesticidePdf.ts)
  it('handles deduplication with % signs', () => {
    expect(buildPesticideProductDescription('', '50% W/V', 'EC')).toBe('50% W/V EC');
    expect(buildPesticideProductDescription('', '50% % W/V', 'EC')).toBe('50% % W/V EC'); // Deduplication doesn't fix % formatting
  });

  it('handles deduplication with units', () => {
    expect(buildPesticideProductDescription('', '12% W/V', 'EC')).toBe('12% W/V EC');
    expect(buildPesticideProductDescription('', 'W/V 12%', 'EC')).toBe('W/V 12% EC'); // Deduplication doesn't reorder
  });

  it('handles PPM and PPB units', () => {
    expect(buildPesticideProductDescription('', '12% PPM', 'EC')).toBe('12% PPM EC');
    expect(buildPesticideProductDescription('', '5% PPB', 'EC')).toBe('5% PPB EC');
  });

  it('handles v/m and v/w units', () => {
    expect(buildPesticideProductDescription('', '12% v/m', 'EC')).toBe('12% v/m EC');
    expect(buildPesticideProductDescription('', '12% v/w', 'EC')).toBe('12% v/w EC');
  });

  it('handles SG formulation in active ingredient', () => {
    expect(buildPesticideProductDescription('', '12% SG', 'SG')).toBe('12% SG');
    expect(buildPesticideProductDescription('', '63% SG', 'SG')).toBe('63% SG');
  });

  it('handles combination products with + separator (deduplication only)', () => {
    // Note: buildPesticideProductDescription is only for single products
    // Combination products are handled separately in statutoryPesticidePdf.ts
    expect(buildPesticideProductDescription('', 'Carbendazim 12% + Mancozeb 63%', 'EC')).toBe('Carbendazim 12% + Mancozeb 63% EC');
  });
});

import { describe, expect, it } from 'vitest';
import {
  farmerIdentityKey,
  farmerTemplateRows,
  maskAadhaar,
  normalText,
  normalizeCode,
  normalizeDigits,
  searchableText,
} from './farmerImport';

describe('farmerImport helpers', () => {
  it('normalizes digits, codes, text, and searchable text', () => {
    expect(normalizeDigits('1234-5678 9012')).toBe('123456789012');
    expect(normalizeDigits(null)).toBe('');
    expect(normalizeCode('  t00 123/a ')).toBe('T00123/A');
    expect(normalText('  Ravi   Kumar  ')).toBe('Ravi Kumar');
    expect(searchableText('  Paddy  Kharif ')).toBe('paddy kharif');
  });

  it('masks Aadhaar keeping only last 4 digits', () => {
    expect(maskAadhaar('1234 5678 9012')).toBe('XXXX-XXXX-9012');
    expect(maskAadhaar('9012')).toBe('XXXX-XXXX-9012');
    expect(maskAadhaar('')).toBe('');
  });

  it('computes deterministic identity keys with proper precedence', () => {
    expect(farmerIdentityKey({ ppb_no: 't 123', aadhaar_no: '9999' })).toBe('ppb:T123');
    expect(farmerIdentityKey({ aadhaar_no: '1234-5678-9012', phone_number: '9999999999' })).toBe('aadhaar:123456789012');
    expect(farmerIdentityKey({ phone_number: '+91 98765 43210' })).toBe('phone:919876543210');
    expect(
      farmerIdentityKey({
        farmer_name_english: 'Suresh',
        father_or_husband_name_english: 'Ramesh',
        village_english: 'Tiryani',
      })
    ).toBe('name:suresh:ramesh:tiryani');
  });

  it('provides a valid template row schema', () => {
    const rows = farmerTemplateRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].ppb_no).toBe('T00000000000');
    expect(rows[0].aadhaar_last4).toBe('0000');
  });
});

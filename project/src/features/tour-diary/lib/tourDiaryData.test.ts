import { describe, expect, it } from 'vitest';
import { HOLIDAYS_2026, HOLIDAYS_2027, TOUR_DIARY_HOLIDAYS, resolveSpecialDateStatus } from './tourDiaryData';
import type { Holiday } from '../types/tourDiaryTypes';

describe('resolveSpecialDateStatus', () => {
  const sampleOptionalHoliday: Holiday = {
    id: 'h-1',
    year: 2026,
    date: '2026-08-21',
    holiday_name: 'Varalakshmi Vratham',
    holiday_type: 'OPTIONAL'
  };

  it('marks optional holiday as Leave when leave_type is OPTIONAL_HOLIDAY_LEAVE', () => {
    // 21-08-2026 is a Friday (not Sunday, not 2nd Saturday)
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 21,
      leaveType: 'OPTIONAL_HOLIDAY_LEAVE',
      displayedHolidays: [sampleOptionalHoliday]
    });

    expect(status).toEqual({
      type: 'leave',
      label: 'Leave'
    });
  });

  it('marks normal leave as Leave when leave_type is NORMAL_LEAVE', () => {
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 20,
      leaveType: 'NORMAL_LEAVE',
      displayedHolidays: []
    });

    expect(status).toEqual({
      type: 'leave',
      label: 'Leave'
    });
  });

  it('marks optional holiday as Optional Holiday when leave_type is OPTIONAL_HOLIDAY', () => {
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 21,
      leaveType: 'OPTIONAL_HOLIDAY',
      displayedHolidays: [sampleOptionalHoliday]
    });

    expect(status).toEqual({
      type: 'optionalHoliday',
      label: 'Optional Holiday – Varalakshmi Vratham'
    });
  });

  it('marks general holiday correctly', () => {
    const generalHoliday: Holiday = {
      id: 'h-2',
      year: 2026,
      date: '2026-08-15',
      holiday_name: 'Independence Day',
      holiday_type: 'GENERAL'
    };

    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 15,
      leaveType: 'NONE',
      displayedHolidays: [generalHoliday]
    });

    expect(status).toEqual({
      type: 'holiday',
      label: 'Holiday – Independence Day'
    });
  });

  it('marks Sunday correctly', () => {
    // 02-08-2026 is Sunday
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 2,
      leaveType: 'NONE',
      displayedHolidays: []
    });

    expect(status).toEqual({
      type: 'sunday',
      label: 'Sunday'
    });
  });

  it('marks 2nd Saturday correctly', () => {
    // 08-08-2026 is Second Saturday of August 2026
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 8,
      leaveType: 'NONE',
      displayedHolidays: []
    });

    expect(status).toEqual({
      type: 'secondSaturday',
      label: '2nd Saturday'
    });
  });

  it('returns null for an ordinary working day without leaves or holidays', () => {
    // 03-08-2026 is Monday
    const status = resolveSpecialDateStatus({
      year: 2026,
      month: 8,
      day: 3,
      leaveType: 'NONE',
      displayedHolidays: []
    });

    expect(status).toBeNull();
  });

  it('includes all 2027 Telangana general and optional holidays in DD-MM-YYYY format', () => {
    const general2027 = HOLIDAYS_2027.filter((h) => h.holiday_type === 'GENERAL');
    const optional2027 = HOLIDAYS_2027.filter((h) => h.holiday_type === 'OPTIONAL');
    expect(general2027).toHaveLength(25);
    expect(optional2027).toHaveLength(25);
    for (const holiday of HOLIDAYS_2027) {
      expect(holiday.year).toBe(2027);
      expect(holiday.date).toMatch(/^\d{2}-\d{2}-2027$/);
    }
    expect(TOUR_DIARY_HOLIDAYS.length).toBe(HOLIDAYS_2026.length + HOLIDAYS_2027.length);
  });
});

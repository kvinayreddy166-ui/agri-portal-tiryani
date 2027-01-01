import { financialYearForDate } from '../../../shared/utils/financialYear';

export interface DateValidationHint {
  status: 'ok' | 'warning' | 'error';
  message: string;
}

const MS_PER_DAY = 86_400_000;

function parseIsoDate(raw?: string): Date | null {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed || !/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function diffDays(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/**
 * Safely computes the Indian Financial Year (e.g. "2026-27") from a YYYY-MM-DD date.
 */
export function resolveFinancialYearFromDate(dateValue?: string): string {
  const parsed = parseIsoDate(dateValue);
  if (!parsed) return '';
  return financialYearForDate(dateValue!.trim());
}

/**
 * Evaluates pesticide manufacture, expiry, and sample-drawn dates for
 * consistency and remaining shelf life at the time of sampling.
 */
export function evaluatePesticideDates(
  sampleDate?: string,
  manufactureDate?: string,
  expiryDate?: string
): DateValidationHint | null {
  const sample = parseIsoDate(sampleDate);
  const mfg = parseIsoDate(manufactureDate);
  const exp = parseIsoDate(expiryDate);

  if (mfg && sample && mfg > sample) {
    return {
      status: 'error',
      message: 'Manufacture date cannot be after the sample drawn date.',
    };
  }

  if (mfg && exp && exp <= mfg) {
    return {
      status: 'error',
      message: 'Expiry date must be after the manufacture date.',
    };
  }

  if (exp && sample) {
    const remaining = diffDays(sample, exp);
    if (remaining < 0) {
      return {
        status: 'error',
        message: `Expired ${Math.abs(remaining)} day(s) before sampling date.`,
      };
    }
    if (remaining === 0) {
      return {
        status: 'warning',
        message: 'Expires on the same day the sample was drawn.',
      };
    }
    if (remaining <= 30) {
      return {
        status: 'warning',
        message: `Near expiry: only ${remaining} day(s) shelf life left on sampling date.`,
      };
    }
    const months = Math.floor(remaining / 30);
    const label = months >= 1 ? `${remaining} days (~${months} mo)` : `${remaining} days`;
    return {
      status: 'ok',
      message: `Valid shelf life: ${label} remaining on sampling date.`,
    };
  }

  if (mfg && exp) {
    const totalDays = diffDays(mfg, exp);
    const months = Math.round(totalDays / 30);
    return {
      status: 'ok',
      message: `Shelf life: ${months} month(s) (${totalDays} days) from manufacture to expiry.`,
    };
  }

  return null;
}

/**
 * Evaluates seed packing date relative to the sample drawn date
 * (Seeds Act standard germination validity: 9 months from test/packing).
 */
export function evaluateSeedPackingDate(
  sampleDate?: string,
  packingDate?: string
): DateValidationHint | null {
  const sample = parseIsoDate(sampleDate);
  const pack = parseIsoDate(packingDate);
  if (!pack || !sample) return null;

  const ageDays = diffDays(pack, sample);
  if (ageDays < 0) {
    return {
      status: 'error',
      message: 'Packing date cannot be after the sample drawn date.',
    };
  }

  const validityDays = 270; // ~9 months
  const remaining = validityDays - ageDays;
  if (remaining < 0) {
    return {
      status: 'warning',
      message: `Over 9 months since packing (${ageDays} days old) — verify germination validity/revalidation.`,
    };
  }
  if (remaining <= 30) {
    return {
      status: 'warning',
      message: `Approaching 9-month packing age (${ageDays} days old, ~${remaining} days left).`,
    };
  }
  return {
    status: 'ok',
    message: `Packed ${ageDays} day(s) before sampling (~${Math.floor(remaining / 30)} mo left in 9-mo window).`,
  };
}

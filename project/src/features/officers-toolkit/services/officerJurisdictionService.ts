import type { OfficerProfile } from '../../auth/types/officerAuth';
import { supabase } from '../../../shared/lib/supabase';
import {
  DISTRICT_DIVISION_MAPPING,
  DIVISION_MANDAL_MAPPING,
  normalizeDistrictName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';

export interface OfficerJurisdictionDefaults {
  officerName: string;
  designation: string;
  qualification: string;
  hrmsId: string;
  phone: string;
  email: string;
  district: string;
  division: string;
  mandal: string;
}

const normalizeKey = (value: unknown) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Resolves the agricultural division for a (district, mandal) pair when division is omitted. */
export function resolveDivisionForMandal(district?: string | null, mandal?: string | null): string {
  const cleanMandal = normalizeKey(mandal);
  const canonicalDistrict = district ? normalizeDistrictName(district) : '';
  const candidateDivisions = canonicalDistrict
    ? DISTRICT_DIVISION_MAPPING[canonicalDistrict] || []
    : Object.keys(DIVISION_MANDAL_MAPPING);

  if (cleanMandal) {
    // Prefer a division whose own name or primary headquarter mandal matches directly
    for (const division of candidateDivisions) {
      const mandals = DIVISION_MANDAL_MAPPING[division] || [];
      if (normalizeKey(division) === cleanMandal || normalizeKey(mandals[0]) === cleanMandal) {
        return division;
      }
    }
    for (const division of candidateDivisions) {
      const mandals = DIVISION_MANDAL_MAPPING[division] || [];
      if (mandals.some((m) => normalizeKey(m) === cleanMandal)) {
        return division;
      }
    }
    for (const [division, mandals] of Object.entries(DIVISION_MANDAL_MAPPING)) {
      if (mandals.some((m) => normalizeKey(m) === cleanMandal)) {
        return division;
      }
    }
  }
  return candidateDivisions[0] || '';
}

export function getOfficerJurisdictionDefaults(
  profile: OfficerProfile | null | undefined
): OfficerJurisdictionDefaults {
  if (!profile) {
    return {
      officerName: '',
      designation: '',
      qualification: '',
      hrmsId: '',
      phone: '',
      email: '',
      district: '',
      division: '',
      mandal: '',
    };
  }
  const mandal = String(profile.mandal || '').trim();
  const rawDistrict = String(profile.district || '').trim();
  const district = rawDistrict
    ? normalizeDistrictName(rawDistrict)
    : mandal
      ? resolveDistrictForMandal(mandal)
      : '';
  const division = String(profile.division || '').trim() || resolveDivisionForMandal(district, mandal);

  return {
    officerName: String(profile.full_name || '').trim(),
    designation: String(profile.designation || '').trim(),
    qualification: String(profile.qualification || '').trim(),
    hrmsId: String(profile.hrms_id || '').trim(),
    phone: String(profile.phone || '').trim(),
    email: String(profile.email || '').trim(),
    district,
    division,
    mandal,
  };
}

let cachedProfileUserId: string | null = null;
let cachedProfile: OfficerProfile | null = null;
let cachedAt = 0;
const PROFILE_CACHE_TTL_MS = 60_000;

export function clearOfficerJurisdictionCache(): void {
  cachedProfileUserId = null;
  cachedProfile = null;
  cachedAt = 0;
}

/** Fetches the signed-in officer's profile from Supabase with a short in-memory cache. */
export async function fetchCurrentOfficerProfile(userId?: string | null): Promise<OfficerProfile | null> {
  try {
    let uid = userId || null;
    if (!uid) {
      const { data } = await supabase.auth.getUser();
      uid = data?.user?.id ?? null;
    }
    if (!uid) return null;

    if (cachedProfileUserId === uid && Date.now() - cachedAt < PROFILE_CACHE_TTL_MS) {
      return cachedProfile;
    }

    const { data, error } = await supabase
      .from('officer_profiles')
      .select('*')
      .eq('id', uid)
      .maybeSingle();

    if (error || !data) return null;
    cachedProfileUserId = uid;
    cachedProfile = data as unknown as OfficerProfile;
    cachedAt = Date.now();
    return cachedProfile;
  } catch {
    return null;
  }
}

/**
 * Non-destructively fills missing officer and jurisdiction fields on a metadata
 * or form payload object from the officer's profile. Existing non-empty values
 * entered by the officer are never overwritten.
 */
export function enrichMetadataWithJurisdiction(
  metadata: Record<string, unknown> | undefined | null,
  profile: OfficerProfile | null | undefined
): Record<string, unknown> {
  const base: Record<string, unknown> = metadata ? { ...metadata } : {};
  const defaults = getOfficerJurisdictionDefaults(profile);
  if (
    !defaults.mandal &&
    !defaults.district &&
    !defaults.division &&
    !defaults.officerName &&
    !defaults.designation &&
    !defaults.hrmsId
  ) {
    return base;
  }

  const setIfEmpty = (target: Record<string, unknown>, key: string, value: string) => {
    if (!value) return;
    const current = String(target[key] ?? '').trim();
    if (!current) target[key] = value;
  };

  setIfEmpty(base, 'mandal', defaults.mandal);
  setIfEmpty(base, 'district', defaults.district);
  setIfEmpty(base, 'division', defaults.division);
  setIfEmpty(base, 'officerName', defaults.officerName);
  setIfEmpty(base, 'designation', defaults.designation);
  setIfEmpty(base, 'qualification', defaults.qualification);
  setIfEmpty(base, 'hrmsId', defaults.hrmsId);
  setIfEmpty(base, 'officerPhone', defaults.phone);

  if (base.payload && typeof base.payload === 'object' && !Array.isArray(base.payload)) {
    const nested = { ...(base.payload as Record<string, unknown>) };
    setIfEmpty(nested, 'mandal', defaults.mandal);
    setIfEmpty(nested, 'district', defaults.district);
    setIfEmpty(nested, 'division', defaults.division);
    setIfEmpty(nested, 'officerName', defaults.officerName);
    setIfEmpty(nested, 'designation', defaults.designation);
    setIfEmpty(nested, 'qualification', defaults.qualification);
    setIfEmpty(nested, 'hrmsId', defaults.hrmsId);
    setIfEmpty(nested, 'officerPhone', defaults.phone);
    base.payload = nested;
  }

  return base;
}

import type { OfficerProfile } from '../../auth/types/officerAuth';
import { supabase } from '../../../shared/lib/supabase';
import {
  DISTRICT_DIVISION_MAPPING,
  DIVISION_MANDAL_MAPPING,
  normalizeDistrictName,
  normalizeMandalName,
  resolveDistrictForMandal,
} from '../../../shared/data/telanganaDistrictMandalData';
import { getPincodeForMandal } from '../../../shared/data/telanganaMandalPincodes';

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
  pinCode: string;
}

const normalizeKey = (value: unknown) =>
  normalizeMandalName(String(value ?? ''))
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
      pinCode: '',
    };
  }
  const mandal = normalizeMandalName(profile.mandal);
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
    pinCode: getPincodeForMandal(district, mandal),
  };
}

export interface OfficerJurisdictionEntry {
  district: string;
  division: string;
  mandal: string;
}

export type OfficerAccessScope = 'statewide' | 'district' | 'mandal' | 'none';
export type NormalizedOfficerDesignation = 'ADMIN' | 'ELEVATED' | 'DAO' | 'DNO' | 'ADA' | 'MAO' | 'AEO' | 'UNKNOWN';

export interface OfficerAccessPolicy {
  scope: OfficerAccessScope;
  designation: NormalizedOfficerDesignation;
  canAccessCommandCenter: boolean;
  canViewOfficerData: boolean;
  isStatewide: boolean;
  isDistrictScoped: boolean;
  isMandalScoped: boolean;
  isAeo: boolean;
  districtDisabled: boolean;
  divisionDisabled: boolean;
  mandalDisabled: boolean;
  assignedDistrict: string;
  assignedDivision: string;
  assignedMandal: string;
}

/** Normalizes officer designation labels/codes to a canonical designation role. */
export function normalizeOfficerDesignation(raw?: string | null): NormalizedOfficerDesignation {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (!upper) return 'UNKNOWN';
  if (upper === 'AEO' || upper.includes('AGRICULTURAL EXTENSION OFFICER')) return 'AEO';
  if (upper === 'MAO' || upper.includes('MANDAL AGRICULTURE OFFICER')) return 'MAO';
  if (
    upper === 'ADA' ||
    upper.includes('ASST. DIRECTOR OF AGRICULTURE') ||
    upper.includes('ASSISTANT DIRECTOR OF AGRICULTURE')
  ) {
    return 'ADA';
  }
  if (upper === 'DAO' || upper.includes('DISTRICT AGRICULTURE OFFICER')) return 'DAO';
  if (upper === 'DNO' || upper.includes('DISTRICT NODAL OFFICER')) return 'DNO';
  return 'UNKNOWN';
}

const isPlaceholderMandal = (value: string) =>
  !value || /^district\s*hq$/i.test(value) || /^others?$/i.test(value);

/**
 * Computes the designation-based access policy for Officer Command Center,
 * Enforcement Tracker, and Downloads.
 */
export function getOfficerAccessPolicy(input: {
  isAdminUser?: boolean;
  isElevatedOfficerUser?: boolean;
  isOfficerUser?: boolean;
  officerProfile?: OfficerProfile | null;
}): OfficerAccessPolicy {
  const { isAdminUser = false, isElevatedOfficerUser = false, isOfficerUser = false, officerProfile } = input;

  const rawDistrict = String(officerProfile?.district || '').trim();
  const rawMandal = String(officerProfile?.mandal || '').trim();
  const cleanMandal = isPlaceholderMandal(rawMandal) ? '' : normalizeMandalName(rawMandal);
  const assignedDistrict = rawDistrict
    ? normalizeDistrictName(rawDistrict)
    : cleanMandal
      ? resolveDistrictForMandal(cleanMandal)
      : '';
  const rawDivision = String(officerProfile?.division || '').trim();
  const normalizedDesig = normalizeOfficerDesignation(officerProfile?.designation);

  if (isAdminUser || isElevatedOfficerUser) {
    return {
      scope: 'statewide',
      designation: isAdminUser ? 'ADMIN' : 'ELEVATED',
      canAccessCommandCenter: true,
      canViewOfficerData: true,
      isStatewide: true,
      isDistrictScoped: false,
      isMandalScoped: false,
      isAeo: false,
      districtDisabled: false,
      divisionDisabled: false,
      mandalDisabled: false,
      assignedDistrict,
      assignedDivision: rawDivision,
      assignedMandal: cleanMandal,
    };
  }

  if (!isOfficerUser || !officerProfile) {
    return {
      scope: 'none',
      designation: 'UNKNOWN',
      canAccessCommandCenter: false,
      canViewOfficerData: false,
      isStatewide: false,
      isDistrictScoped: false,
      isMandalScoped: false,
      isAeo: false,
      districtDisabled: true,
      divisionDisabled: true,
      mandalDisabled: true,
      assignedDistrict: '',
      assignedDivision: '',
      assignedMandal: '',
    };
  }

  if (normalizedDesig === 'AEO' || normalizedDesig === 'UNKNOWN') {
    return {
      scope: 'none',
      designation: normalizedDesig,
      canAccessCommandCenter: false,
      canViewOfficerData: false,
      isStatewide: false,
      isDistrictScoped: false,
      isMandalScoped: false,
      isAeo: normalizedDesig === 'AEO',
      districtDisabled: true,
      divisionDisabled: true,
      mandalDisabled: true,
      assignedDistrict,
      assignedDivision: rawDivision,
      assignedMandal: cleanMandal,
    };
  }

  if (normalizedDesig === 'DAO' || normalizedDesig === 'DNO' || normalizedDesig === 'ADA') {
    return {
      scope: 'district',
      designation: normalizedDesig,
      canAccessCommandCenter: Boolean(assignedDistrict),
      canViewOfficerData: Boolean(assignedDistrict),
      isStatewide: false,
      isDistrictScoped: true,
      isMandalScoped: false,
      isAeo: false,
      districtDisabled: true,
      divisionDisabled: true,
      mandalDisabled: false,
      assignedDistrict,
      assignedDivision: rawDivision,
      assignedMandal: cleanMandal,
    };
  }

  // MAO: Mandal-only access (district, division, and mandal dropdowns all disabled)
  const assignedDivision = rawDivision || (cleanMandal ? resolveDivisionForMandal(assignedDistrict, cleanMandal) : '');
  return {
    scope: 'mandal',
    designation: 'MAO',
    canAccessCommandCenter: Boolean(assignedDistrict && cleanMandal),
    canViewOfficerData: Boolean(assignedDistrict && cleanMandal),
    isStatewide: false,
    isDistrictScoped: false,
    isMandalScoped: true,
    isAeo: false,
    districtDisabled: true,
    divisionDisabled: true,
    mandalDisabled: true,
    assignedDistrict,
    assignedDivision,
    assignedMandal: cleanMandal,
  };
}

let cachedProfileUserId: string | null = null;
let cachedProfile: OfficerProfile | null = null;
let cachedAt = 0;
let cachedJurisdictionsUserId: string | null = null;
let cachedJurisdictionsMap: Map<string, OfficerJurisdictionEntry> | null = null;
let cachedJurisdictionsAt = 0;
const PROFILE_CACHE_TTL_MS = 60_000;

export function clearOfficerJurisdictionCache(): void {
  cachedProfileUserId = null;
  cachedProfile = null;
  cachedAt = 0;
  cachedJurisdictionsUserId = null;
  cachedJurisdictionsMap = null;
  cachedJurisdictionsAt = 0;
}

/**
 * Fetches (officer_id -> { district, division, mandal }) via the safe
 * `get_accessible_officer_jurisdictions` RPC (no PII) so legacy records and
 * documents lacking location metadata resolve to their owner's jurisdiction.
 */
export async function fetchAccessibleOfficerJurisdictions(
  userId?: string | null
): Promise<Map<string, OfficerJurisdictionEntry>> {
  const empty = new Map<string, OfficerJurisdictionEntry>();
  try {
    let uid = userId || null;
    if (!uid) {
      const { data } = await supabase.auth.getSession();
      uid = data?.session?.user?.id ?? null;
    }
    if (!uid) return empty;

    if (
      cachedJurisdictionsUserId === uid &&
      cachedJurisdictionsMap &&
      Date.now() - cachedJurisdictionsAt < PROFILE_CACHE_TTL_MS
    ) {
      return cachedJurisdictionsMap;
    }

    const { data, error } = await (supabase as unknown as {
      rpc: (fn: string) => Promise<{
        data: Array<{ officer_id: string; district: string; division: string; mandal: string }> | null;
        error: unknown;
      }>;
    }).rpc('get_accessible_officer_jurisdictions');

    if (error || !Array.isArray(data)) {
      return empty;
    }

    const map = new Map<string, OfficerJurisdictionEntry>();
    for (const row of data) {
      if (!row?.officer_id) continue;
      const rawMandal = String(row.mandal || '').trim();
      const mandal = isPlaceholderMandal(rawMandal) ? '' : rawMandal;
      const rawDistrict = String(row.district || '').trim();
      const district = rawDistrict
        ? normalizeDistrictName(rawDistrict)
        : mandal
          ? resolveDistrictForMandal(mandal)
          : '';
      const rawDivision = String(row.division || '').trim();
      const division = rawDivision || (district && mandal ? resolveDivisionForMandal(district, mandal) : '');
      map.set(row.officer_id, { district, division, mandal });
    }

    cachedJurisdictionsUserId = uid;
    cachedJurisdictionsMap = map;
    cachedJurisdictionsAt = Date.now();
    return map;
  } catch {
    return empty;
  }
}

/**
 * Non-destructively fills missing district/division/mandal on a record or
 * document metadata object using the owning officer's profile jurisdiction.
 */
export function enrichMetadataWithOfficerFallback(
  metadata: Record<string, unknown> | undefined | null,
  officerId: string | null | undefined,
  jurisdictionsMap: Map<string, OfficerJurisdictionEntry>
): Record<string, unknown> {
  const base: Record<string, unknown> = metadata ? { ...metadata } : {};
  if (!officerId) return base;
  const entry = jurisdictionsMap.get(officerId);
  if (!entry) return base;

  const hasText = (val: unknown) => {
    const s = String(val ?? '').trim();
    return Boolean(s) && !/^others?$/i.test(s) && !/^district\s*hq$/i.test(s);
  };
  const payloadObj =
    base.payload && typeof base.payload === 'object' && !Array.isArray(base.payload)
      ? (base.payload as Record<string, unknown>)
      : null;
  const formObj =
    base.form && typeof base.form === 'object' && !Array.isArray(base.form)
      ? (base.form as Record<string, unknown>)
      : null;

  const hasDistrict =
    hasText(base.district) ||
    hasText(base.manualDistrict) ||
    hasText(payloadObj?.district) ||
    hasText(payloadObj?.manualDistrict) ||
    hasText(formObj?.district) ||
    hasText(formObj?.manualDistrict);

  const hasMandal =
    hasText(base.mandal) ||
    hasText(base.manualMandal) ||
    hasText(base.placeOfCollectionMandal) ||
    hasText(payloadObj?.mandal) ||
    hasText(payloadObj?.manualMandal) ||
    hasText(formObj?.mandal) ||
    hasText(formObj?.manualMandal);

  const hasDivision =
    hasText(base.division) ||
    hasText(base.manualDivision) ||
    hasText(payloadObj?.division) ||
    hasText(formObj?.division);

  if (!hasDistrict && hasText(entry.district)) base.district = normalizeDistrictName(entry.district);
  if (!hasDivision && hasText(entry.division)) base.division = entry.division;
  if (!hasMandal && hasText(entry.mandal)) base.mandal = normalizeMandalName(entry.mandal);

  return base;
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

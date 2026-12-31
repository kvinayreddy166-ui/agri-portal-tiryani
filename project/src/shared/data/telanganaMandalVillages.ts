import { normalizeDistrictName } from './telanganaDistrictMandalData';

type VillagesByMandal = Record<string, Record<string, string[]>>;

let cache: VillagesByMandal | null = null;
let inflight: Promise<VillagesByMandal> | null = null;

function normalizeKey(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(?:ct|og|part|partly|municipality|township)\b/g, ' ')
    .replace(/[^a-z0-9]/g, '')
    .replace(/pally|palli|palle|pallyy|palley/g, 'pali')
    .replace(/oor|ur/g, 'ur')
    .replace(/goan/g, 'gaon')
    .replace(/w/g, 'v')
    .replace(/y/g, 'i')
    .replace(/z/g, 'j')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'k')
    .replace(/ph/g, 'p')
    .replace(/sh/g, 's')
    .replace(/th/g, 't')
    .replace(/ee/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/([a-z])\1+/g, '$1');
}

async function fetchVillagesData(): Promise<VillagesByMandal> {
  if (cache) return cache;
  if (!inflight) {
    inflight = fetch('/data/telangana-mandal-villages.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<VillagesByMandal>;
      })
      .then((data) => {
        cache = data;
        return data;
      })
      .catch(() => {
        inflight = null;
        return {};
      });
  }
  return inflight;
}

/**
 * Lazily loads the village list for a given Telangana (district, mandal) from
 * `/data/telangana-mandal-villages.json` (cached in memory after first load).
 */
export async function loadVillagesForMandal(
  district: string | null | undefined,
  mandal: string | null | undefined
): Promise<string[]> {
  const rawMandal = String(mandal ?? '').trim();
  if (!rawMandal) return [];

  const data = await fetchVillagesData();
  const canonicalDistrict = normalizeDistrictName(district);
  const mKey = normalizeKey(rawMandal);

  if (canonicalDistrict && data[canonicalDistrict]) {
    const distMap = data[canonicalDistrict];
    if (distMap[rawMandal]) return distMap[rawMandal];
    for (const [key, villages] of Object.entries(distMap)) {
      if (normalizeKey(key) === mKey) return villages;
    }
  }

  // Fallback across all districts if district is missing or alternate
  for (const distMap of Object.values(data)) {
    if (distMap[rawMandal]) return distMap[rawMandal];
    for (const [key, villages] of Object.entries(distMap)) {
      if (normalizeKey(key) === mKey) return villages;
    }
  }

  return [];
}

/**
 * Lazily loads all unique villages across every mandal in a given Telangana
 * district (used for district/division-level roles such as DAO and ADA).
 */
export async function loadVillagesForDistrict(
  district: string | null | undefined
): Promise<string[]> {
  const canonicalDistrict = normalizeDistrictName(district);
  if (!canonicalDistrict) return [];

  const data = await fetchVillagesData();
  const distMap = data[canonicalDistrict];
  if (!distMap) return [];

  const unique = new Map<string, string>();
  for (const villages of Object.values(distMap)) {
    for (const v of villages) {
      const key = v.toLowerCase();
      if (!unique.has(key)) unique.set(key, v);
    }
  }
  return Array.from(unique.values()).sort((a, b) => a.localeCompare(b));
}

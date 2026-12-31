import { OLMS_NOTIFIED_VARIETIES } from '../../sampling-hub/data/olmsNotifiedVarietiesData';
import { OLMS_SEED_COMPANIES } from '../../sampling-hub/data/olmsSeedCompaniesData';
import { CIBRC_FORMULATIONS } from '../../sampling-hub/data/cibrcFormulationsData';
import { OLMS_MANUFACTURERS } from '../../sampling-hub/data/olmsManufacturersData';
import {
  FERTILIZER_GRADE_SUGGESTIONS,
  FERTILIZER_MANUFACTURER_IMPORTERS,
} from '../../sampling-hub/data/fertilizerGradesData';

export { FERTILIZER_GRADE_SUGGESTIONS, OLMS_SEED_COMPANIES };

const CROP_KEY_ALIASES: Record<string, string> = {
  bengalgram: 'bengal gram',
  blackgram: 'black gram',
  greengram: 'green gram',
  redgram: 'red gram',
  bittergourd: 'bitter gourd',
  bottlegourd: 'bottel gourd',
  clusterbean: 'cluster bean',
  frenchbean: 'french bean',
  horsegram: 'horse gram',
  ridgegourd: 'ridge gourd',
  snakegourd: 'snake gourd',
  spongegourd: 'sponge gourd',
  sunhemp: 'sun hemp',
};

export const ALL_SEED_CROPS: string[] = Object.keys(OLMS_NOTIFIED_VARIETIES)
  .map((k) => k.replace(/\b\w/g, (ch) => ch.toUpperCase()))
  .sort((a, b) => a.localeCompare(b));

export const ALL_SEED_VARIETIES: string[] = Array.from(
  new Set(Object.values(OLMS_NOTIFIED_VARIETIES).flat())
).sort((a, b) => a.localeCompare(b));

export function getSeedVarietiesForCrop(crop: string): string[] {
  const key = crop.trim().toLowerCase();
  if (!key) return ALL_SEED_VARIETIES;
  const resolved = CROP_KEY_ALIASES[key] ?? key;
  return OLMS_NOTIFIED_VARIETIES[resolved] ?? ALL_SEED_VARIETIES;
}

export const PESTICIDE_MANUFACTURER_SUGGESTIONS: string[] = Array.from(
  new Set(OLMS_MANUFACTURERS.map((m) => m.manufacturerName.trim()).filter(Boolean))
).sort((a, b) => a.localeCompare(b));

export const PESTICIDE_TECHNICAL_SUGGESTIONS: string[] = Array.from(
  new Set(CIBRC_FORMULATIONS.map((f) => f.displayName.trim()).filter(Boolean))
).sort((a, b) => a.localeCompare(b));

export const FERTILIZER_COMPANY_SUGGESTIONS: string[] = Array.from(
  new Set(FERTILIZER_MANUFACTURER_IMPORTERS)
).sort((a, b) => a.localeCompare(b));

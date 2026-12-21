import { localTodayDate } from '../../../shared/utils/dateUtils';
import type { jsPDF as JsPdfInstance } from 'jspdf';
import { setupPdfUnicodeFonts } from '../../../shared/lib/pdfUnicodeFonts';
import { applyDeterministicPdfMetadata } from '../../../shared/lib/pdfDeterministic';
import { statutoryDesignationDisplay } from '../../../shared/data/assistantDirectorLocation';
import { buildPesticideProductDescription } from './pesticideProductDescription';

export type PesticideStatutoryFormType = 'VC' | 'VD' | 'VE' | 'DOCKET';

export type ActiveIngredient = {
  name: string;
  concentration: string;
};

export type PesticidePdfValues = {
  officerName: string;
  designation: string;
  officeAddress: string;
  officerEmail: string;
  district: string;
  mandal: string;
  place: string;
  date: string;
  sampleDrawnDate: string;
  sampleDrawnDay: string;
  sampleDrawnMonth: string;
  sampleDrawnYear: string;
  dealerName: string;
  dealerAddress: string;
  premisesLocation: string;
  licenseNumber: string;
  licenseDate: string;
  authorizationLicenseNumber: string;
  insecticideCommonName: string;
  technicalName: string;
  tradeName: string;
  activeIngredient: string; // Legacy field for backward compatibility
  activeIngredients: ActiveIngredient[]; // New structured field
  formulationType: string;
  manualFormulationType: string;
  manufacturedBy: string;
  marketedBy: string;
  distributorName: string;
  registrationNumber: string;
  manufacturingLicenseNumber: string;
  batchNumber: string;
  manufactureDate: string;
  expiryDate: string;
  packingCondition: string;
  sampleQuantity: string;
  sampleQuantityAnalysis: string;
  stockBeforeSampling: string;
  stockRegisterFolio: string;
  stockReceiptDetails: string;
  invoiceParticulars: string;
  invoiceNumber: string;
  invoiceDate: string;
  stockReceiptDate: string;
  stockPosition: string;
  stockAfterSampling: string;
  stockAfterSamplingManuallyEdited?: boolean;
  specimenSeal: string;
  distinctMark: string;
  cdaCode: string;
  qciSealParticulars: string;
  caSealParticulars: string;
  otherInformation: string;
  labAddress: string;
  qualification: string;
  manualQualification: string;
  manualDistrict: string;
  manualMandal: string;
  manualDivision: string;
  office: string;
  placeOfCollectionMandal: string;
  manualPlaceOfCollection: string;
  sampleDrawingMandal: string;
  ptlName: string;
  ptlNameMode: 'default' | 'empty';
  dispatchDate: string;
  pincode: string;
  email: string;
  sampleSerialNumber: string;
  // Covering Letter Details
  financialYear: string;
  letterNumber: string;
  letterDate: string;
  authorityType: 'DAO' | 'ADA';
  memoNumber: string;
  memoDate: string;
  division: string;
  customDivision: string;
  officerPhone: string;
};

export const initialPesticidePdfValues: PesticidePdfValues = {
  officerName: '',
  designation: '',
  officeAddress: '',
  officerEmail: '',
  district: '',
  mandal: '',
  place: '',
  date: localTodayDate(),
  sampleDrawnDate: localTodayDate(),
  sampleDrawnDay: '',
  sampleDrawnMonth: '',
  sampleDrawnYear: '',
  dealerName: '',
  dealerAddress: '',
  premisesLocation: '',
  licenseNumber: '',
  licenseDate: '',
  authorizationLicenseNumber: '',
  insecticideCommonName: '',
  technicalName: '',
  tradeName: '',
  activeIngredient: '',
  activeIngredients: [],
  formulationType: '',
  manualFormulationType: '',
  manufacturedBy: '',
  marketedBy: '',
  distributorName: '',
  registrationNumber: '',
  manufacturingLicenseNumber: '',
  batchNumber: '',
  manufactureDate: '',
  expiryDate: '',
  packingCondition: '',
  sampleQuantity: '',
  sampleQuantityAnalysis: '',
  stockBeforeSampling: '',
  stockAfterSampling: '',
  stockAfterSamplingManuallyEdited: false,
  stockRegisterFolio: '',
  stockReceiptDetails: '',
  invoiceParticulars: '',
  invoiceNumber: '',
  invoiceDate: '',
  stockReceiptDate: '',
  stockPosition: '',
  specimenSeal: '',
  distinctMark: '',
  cdaCode: '',
  qciSealParticulars: '',
  caSealParticulars: '',
  otherInformation: '',
  labAddress: 'The Insecticide Analyst,\nDeputy Director of Agriculture (IA),\nPesticide Testing Laboratory & Coding Centre,\nSAMETI Complex, Old Malakpet,\nHyderabad -500036.',
  qualification: '',
  manualQualification: '',
  manualDistrict: '',
  manualMandal: '',
  manualDivision: '',
  office: '',
  placeOfCollectionMandal: '',
  manualPlaceOfCollection: '',
  sampleDrawingMandal: '',
  ptlName: '',
  ptlNameMode: 'default',
  dispatchDate: '',
  pincode: '',
  email: '',
  sampleSerialNumber: '',
  // Covering Letter Details
  financialYear: '',
  letterNumber: '',
  letterDate: localTodayDate(),
  authorityType: 'DAO',
  memoNumber: '',
  memoDate: '',
  division: '',
  customDivision: '',
  officerPhone: '',
};

// Helper functions for backward compatibility and combination detection

export function isCombinationProduct(technicalName: string): boolean {
  if (!technicalName) return false;
  return technicalName.includes('+') || technicalName.includes('&');
}

export function isCombinationProductFromActiveIngredient(activeIngredient: string): boolean {
  if (!activeIngredient) return false;
  // Check if active ingredient contains multiple name+concentration patterns
  // Pattern: "Name 18.5% Name 22%" or "18.5% 22%" or "Name 18.5% + Name 22%"
  const trimmed = activeIngredient.trim();
  
  // Check for explicit + or & separators
  if (trimmed.includes('+') || trimmed.includes('&')) {
    return true;
  }
  
  // Check for multiple concentration values
  const parts = trimmed.split(/\s+/);
  let concentrationCount = 0;
  parts.forEach(part => {
    if (/^\d+(\.\d+)?%?$/.test(part)) {
      concentrationCount++;
    }
  });
  
  return concentrationCount > 1;
}

export function normalizeConcentration(concentration: string): string {
  if (!concentration) return '';

  // Normalize concentration by removing spaces around % and between % and units
  // Examples:
  // "20 % w/w" → "20% w/w"
  // "20% w/w" → "20% w/w"
  // "20 %w/w" → "20% w/w"
  // "20%w/w" → "20% w/w"
  // "20 % W/W" → "20% W/W"
  // "20% W/W" → "20% W/W"
  // "20 w/w" → "20% w/w" (add missing %)
  // "20 % s/p" → "20% s/p" (support s/p, g/g, e/c units)

  let normalized = concentration.trim();

  // Step 1: Remove spaces around %: "20 %" → "20%", "% w/w" → "%w/w"
  normalized = normalized.replace(/\s*%\s*/g, '%');

  // Step 2: Add space between % and units if missing: "20%w/w" → "20% w/w"
  normalized = normalized.replace(/%(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)/gi, '% $1');

  // Step 3: Add % before units if it's missing (e.g., "20 w/w" → "20% w/w")
  // This must come after step 2 to avoid double-adding %
  normalized = normalized.replace(/(\d+(?:\.\d+)?)\s+(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)/gi, '$1% $2');

  return normalized;
}

export function normalizeActiveIngredientString(activeIngredient: string): string {
  if (!activeIngredient) return '';

  // Normalize the entire active ingredient string to handle spaces around % and units
  // This ensures that "Acephate 18 % w/w Imidacloprid 20 % w/v" becomes "Acephate 18% w/w Imidacloprid 20% w/v"
  let normalized = activeIngredient.trim();

  // Step 0: Handle units before % (e.g., "V/W 12%" → "12% V/W")
  // Move units that appear before the number to after the %
  normalized = normalized.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');

  // Step 1: Remove spaces around %: "20 %" → "20%", "% w/w" → "%w/w"
  normalized = normalized.replace(/\s*%\s*/g, '%');

  // Step 1.5: Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
  normalized = normalized.replace(/%\s*%/g, '%');

  // Step 2: Add space between % and units if missing: "20%w/w" → "20% w/w"
  normalized = normalized.replace(/%(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)/gi, '% $1');

  // Step 3: Add % before units if it's missing (e.g., "20 w/w" → "20% w/w")
  // This must come after step 2 to avoid double-adding %
  normalized = normalized.replace(/(\d+(?:\.\d+)?)\s+(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)/gi, '$1% $2');

  return normalized;
}

export function parseCombinationActiveIngredient(activeIngredient: string): Array<{name: string, concentration: string}> {
  if (!activeIngredient) return [];

  const result: Array<{name: string, concentration: string}> = [];

  // Pattern to match: "Name concentration" where concentration can be "18%", "18% w/w", "18% w/v", "18% v/v", "18% v/m", "18% SG", "18 w/w", "18", etc.
  // Concentration pattern: number (with optional decimal) + optional % + optional space + optional unit (w/w, w/v, v/v, v/m, v/w, s/p, g/g, e/c, PPM, PPB, formulation codes like SG, WP, EC, etc.)
  // This preserves the order as entered: % before units if entered that way
  const concentrationPattern = /(\d+(?:\.\d+)?(?:%?\s*(?:w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)?))/gi;
  
  let lastIndex = 0;
  let match;

  while ((match = concentrationPattern.exec(activeIngredient)) !== null) {
    let concentration = match[1];
    let name = activeIngredient.substring(lastIndex, match.index).trim();

    // Remove any % signs from the name (should not be there)
    name = name.replace(/%/g, '').trim();

    // Handle case where formulation code appears before concentration (e.g., "MANCOZEB EC 63%")
    // Move formulation code to end of concentration
    const formulationBeforeConc = name.match(/\s+(EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)\s*$/i);
    if (formulationBeforeConc) {
      const formulationCode = formulationBeforeConc[1];
      name = name.replace(/\s+(EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)\s*$/i, '').trim();
      // Add formulation code to end of concentration
      concentration = `${concentration} ${formulationCode}`;
    }

    if (name || concentration) {
      result.push({
        name: name,
        concentration: concentration.trim()
      });
    }

    lastIndex = concentrationPattern.lastIndex;
  }

  // Handle any remaining text after the last concentration
  if (lastIndex < activeIngredient.length) {
    const remaining = activeIngredient.substring(lastIndex).trim();
    if (remaining) {
      result.push({
        name: remaining,
        concentration: ''
      });
    }
  }

  return result;
}

export function extractIngredientNames(technicalName: string): string[] {
  if (!technicalName) return [];
  
  // Split by + or & (case-insensitive, whitespace-tolerant)
  const parts = technicalName.split(/\s*[+&]\s*/i);
  
  // Extract names, removing concentrations and trimming
  return parts.map(part => {
    // Remove concentration patterns like "40.1%" or "40.1" and formulation types
    const name = part.replace(/\s+\d+(\.\d+)?%?/g, '').replace(/\s+(MTF|PGP|PGR|RTU|ULV|WDG|WSC|WSG|WSL|WSP|AE|AF|AI|AS|BB|BR|CG|CM|CS|DC|DF|DP|DS|EC|ES|EW|FL|FS|FU|GL|GR|LC|LS|LV|ME|OD|PA|PS|RB|SC|SD|SE|SG|SL|SP|TB|TC|TK|VP|WG|WP|WS|ZC|A|B|C|D|E|F|G|L|M|P|S|W)$/i, '').trim();
    return name;
  }).filter(name => name.length > 0);
}

export function sanitizeTechnicalName(technicalName: string): string {
  if (!technicalName) return '';

  // Remove % signs from technical name (should not be there)
  let sanitized = technicalName.replace(/%/g, '').trim();

  // Remove formulation codes first
  sanitized = sanitized.replace(/\s+(EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG|WG|WP)\b/gi, '').trim();

  // Remove concentration patterns from technical name
  // This removes patterns like "40.1%" or "40.1" that might be embedded
  sanitized = sanitized.replace(/\s+\d+(\.\d+)?%?/g, '').trim();

  // Remove concentration units that might be embedded (w/v, w/w, v/v, v/m, v/w, s/p, g/g, e/c, PPM, PPB)
  sanitized = sanitized.replace(/\s+(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)/gi, '').trim();

  // Remove lone % signs that might remain (should not be there after initial removal)
  sanitized = sanitized.replace(/\s+%/g, '').trim();
  sanitized = sanitized.replace(/%\s*$/g, '').trim();

  // Normalize & to +
  const normalized = sanitized.replace(/&/g, '+');

  // Clean up spacing around +
  return normalized.replace(/\s*\+\s*/g, ' + ');
}

export function buildActiveIngredientString(activeIngredients: ActiveIngredient[] = []): string {
  return activeIngredients
    .map((item) => {
      const name = item.name?.trim() || '';
      const conc = item.concentration?.trim() || '';
      return name && conc ? `${name} ${conc}` : (name || conc);
    })
    .filter((part) => part !== '')
    .join(' ');
}

export function normalizeActiveIngredients(values: PesticidePdfValues): PesticidePdfValues {
  const normalized = { ...values };
  
  // Check if current technicalName indicates a combination product
  const isCombo = isCombinationProduct(normalized.technicalName);
  const ingredientNames = extractIngredientNames(normalized.technicalName);
  
  // If technicalName changed from combination to single, reset activeIngredients
  if (!isCombo && normalized.activeIngredients && normalized.activeIngredients.length > 1) {
    // Reset to single entry, preserve first concentration if available
    const existingConcentration = normalized.activeIngredients[0]?.concentration || normalized.activeIngredient || '';
    normalized.activeIngredients = [{
      name: '',
      concentration: existingConcentration
    }];
    normalized.activeIngredient = existingConcentration;
  }
  
  // If technicalName changed or is a combination, sync activeIngredients names and legacy activeIngredient string
  if (isCombo && ingredientNames.length > 0) {
    const existingConcentrations = normalized.activeIngredients || [];
    const hasExistingEntries = existingConcentrations.length > 0;
    const hasAnyConc = existingConcentrations.some((item) => Boolean(item.concentration?.trim()));
    if (hasExistingEntries || !normalized.activeIngredient?.trim()) {
      normalized.activeIngredients = ingredientNames.map((name, index) => ({
        name: name.trim(),
        concentration: existingConcentrations[index]?.concentration || ''
      }));
      if (hasExistingEntries && (hasAnyConc || normalized.activeIngredient?.trim())) {
        normalized.activeIngredient = buildActiveIngredientString(normalized.activeIngredients);
      }
    }
  }
  
  // Normalize concentration values in activeIngredients array to handle spaces around % and units
  if (normalized.activeIngredients && normalized.activeIngredients.length > 0) {
    normalized.activeIngredients = normalized.activeIngredients.map(ingredient => ({
      ...ingredient,
      concentration: normalizeConcentration(ingredient.concentration || '')
    }));
  }
  
  // If activeIngredients array is empty but activeIngredient has data, migrate it
  if (!normalized.activeIngredients || normalized.activeIngredients.length === 0) {
    if (normalized.activeIngredient && normalized.activeIngredient.trim()) {
      // Try to parse legacy format: "18.5%" or "Chlorantraniliprole 18.5%"
      const legacyValue = normalized.activeIngredient.trim();
      
      // Check if it's just a percentage (e.g., "18.5%")
      if (/^\d+(\.\d+)?%?$/.test(legacyValue)) {
        // When it's just a percentage, don't include technical name in activeIngredients
        // to avoid duplication in PDF output (technicalName is already displayed separately)
        normalized.activeIngredients = [{
          name: '',
          concentration: legacyValue.replace('%', '')
        }];
      } else {
        // Check for combination format: "40.1 + 3.9" or "Name 40.1% + Name 3.9%"
        if (legacyValue.includes('+') || legacyValue.includes('&')) {
          const parts = legacyValue.split(/\s*[+&]\s*/i);
          normalized.activeIngredients = parts.map(part => {
            const match = part.match(/^(.+?)\s+(\d+(\.\d+)?%?)$/);
            if (match) {
              return {
                name: match[1].trim(),
                concentration: match[2].replace('%', '')
              };
            }
            // If just a number, use as concentration without name
            if (/^\d+(\.\d+)?%?$/.test(part.trim())) {
              return {
                name: '',
                concentration: part.trim().replace('%', '')
              };
            }
            // Fallback: treat as name with empty concentration
            return {
              name: part.trim(),
              concentration: ''
            };
          });
        } else {
          // It might be "Name 18.5%" format, try to extract
          const match = legacyValue.match(/^(.+?)\s+(\d+(\.\d+)?%?)$/);
          if (match) {
            normalized.activeIngredients = [{
              name: match[1].trim(),
              concentration: match[2].replace('%', '')
            }];
          } else {
            // Fallback: use as concentration without technical name to avoid duplication
            normalized.activeIngredients = [{
              name: '',
              concentration: legacyValue.replace('%', '')
            }];
          }
        }
      }
    }
  }
  
  // Ensure activeIngredients is always an array
  if (!normalized.activeIngredients) {
    normalized.activeIngredients = [];
  }
  
  return normalized;
}

export function formatActiveIngredientsForDisplay(activeIngredients: ActiveIngredient[], legacyActiveIngredient: string): string {
  // If we have structured active ingredients, use them
  if (activeIngredients && activeIngredients.length > 0) {
    return activeIngredients
      .map(ai => {
        // Remove any % signs from the name (should not be there)
        const name = ai.name?.replace(/%/g, '').trim() || '';
        let concentration = ai.concentration?.trim() || '';
        // Normalize concentration to handle units before %
        // Move units that appear before the number to after the %
        concentration = concentration.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');
        // Don't remove formulation codes from concentration - keep them as part of the concentration
        // Only fix % formatting
        let cleanedConc = concentration;

        // Remove % that appears after w/w or at the end incorrectly
        cleanedConc = cleanedConc.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
        cleanedConc = cleanedConc.replace(/%$/g, '');

        // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
        cleanedConc = cleanedConc.replace(/%\s*%/g, '%');

        // Add % after numeric value if not present (no space between number and %)
        const numericMatch = cleanedConc.match(/^(\d+(?:\.\d+)?)/);
        if (numericMatch) {
          const numeric = numericMatch[1];
          // Check if % is already present after the number
          if (!cleanedConc.match(new RegExp(`^${numeric}%`))) {
            // Insert % right after the number without space
            cleanedConc = cleanedConc.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
          }
        }

        // Ensure unit appears after % if present
        // Match pattern like "18 w/v" or "18% w/v" or "18% SG" and normalize to "18% w/v" or "18% SG"
        const unitMatch = cleanedConc.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
        if (unitMatch) {
          const [, numeric, , unit] = unitMatch;
          cleanedConc = `${numeric}% ${unit}`;
        }

        // Only include name if it's not empty
        return name && cleanedConc ? `${name} ${cleanedConc}` : (name || cleanedConc);
      })
      .filter(part => part && part.trim() !== '')
      .join(' + ');
  }

  // Fallback to legacy field
  if (legacyActiveIngredient) {
    let cleaned = legacyActiveIngredient.trim();
    // Normalize concentration to handle units before %
    // Move units that appear before the number to after the %
    cleaned = cleaned.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');
    // Don't remove formulation codes from concentration - keep them as part of the concentration
    // Only fix % formatting
    let cleanedConc = cleaned;

    // Remove % that appears after w/w or at the end incorrectly
    cleanedConc = cleanedConc.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
    cleanedConc = cleanedConc.replace(/%$/g, '');

    // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
    cleanedConc = cleanedConc.replace(/%\s*%/g, '%');

    // Add % after numeric value if not present (no space between number and %)
    const numericMatch = cleanedConc.match(/^(\d+(?:\.\d+)?)/);
    if (numericMatch) {
      const numeric = numericMatch[1];
      // Check if % is already present after the number
      if (!cleanedConc.match(new RegExp(`^${numeric}%`))) {
        // Insert % right after the number without space
        cleanedConc = cleanedConc.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
      }
    }

    // Ensure unit appears after % if present
    // Match pattern like "18 w/v" or "18% w/v" or "18% SG" and normalize to "18% w/v" or "18% SG"
    const unitMatch = cleanedConc.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
    if (unitMatch) {
      const [, numeric, , unit] = unitMatch;
      cleanedConc = `${numeric}% ${unit}`;
    }

    return cleanedConc;
  }
  
  return '';
}

export const pesticideFormTitles: Record<PesticideStatutoryFormType, string> = {
  VC: 'FORM V(C)',
  VD: 'FORM V(D)',
  VE: 'FORM V(E)',
  DOCKET: 'DOCKET SHEET',
};

const PAGE = { marginX: 18, top: 22, bottom: 276, width: 210, height: 297 };
const PDF_FONT = 'times';
const BODY_SIZE = 12.2;
const TITLE_SIZE = 15;
const LINE_HEIGHT = 6.2;

// On page 1 of Docket Sheet, title "DOCKET SHEET" is rendered at PAGE.top - 6 (16mm).
// Then cursor advances by 8 + 8 - 5 = 11mm, placing the first field at PAGE.top + 5 (27mm).
// To maintain identical header styling, positioning, and content start position on every
// subsequent page:
const DOCKET_TITLE_Y = PAGE.top - 6;
const DOCKET_CONTENT_START_Y = PAGE.top + 5;

// Tracks continuation pages created during docket rendering that need watermark + header.
// Populated by ensure/fieldList page-breaks when _docketContinuationTracking is enabled.
let _docketStartPage = 1;
let _docketContinuationTracking = false;
let _docketContinuationPages: number[] = [];

type PdfCursor = {
  doc: JsPdfInstance;
  y: number;
  contentWidth: number;
};

export async function generatePesticideStatutoryPdf(formType: PesticideStatutoryFormType, values: PesticidePdfValues, _watermarkEnabled: boolean = false) {
  const { jsPDF } = await import('jspdf');
  const doc = createDocument(jsPDF, `${pesticideFormTitles[formType]} - Pesticide Sampling`);
  await setupPdfUnicodeFonts(doc);
  await drawWatermark(doc);
  drawPesticideForm(doc, formType, normalizePesticideValues(values));
  if (formType === 'DOCKET') {
    await drawDocketContinuationHeaders(doc);
  }
  return doc;
}

export async function generateAllPesticideStatutoryPdf(values: PesticidePdfValues, _watermarkEnabled: boolean = false) {
  const { jsPDF } = await import('jspdf');
  const doc = createDocument(jsPDF, 'Form VC VD VE Docket - Pesticide Sampling');
  await setupPdfUnicodeFonts(doc);
  const normalized = normalizePesticideValues(values);
  await drawWatermark(doc);
  drawPesticideForm(doc, 'VD', normalized);
  doc.addPage();
  await drawWatermark(doc);
  drawPesticideForm(doc, 'VE', normalized);
  doc.addPage();
  await drawWatermark(doc);
  drawPesticideForm(doc, 'VC', normalized);
  doc.addPage();
  await drawWatermark(doc);
  drawPesticideForm(doc, 'DOCKET', normalized);
  await drawDocketContinuationHeaders(doc);
  return doc;
}

export function getPesticidePdfFileName(formType: PesticideStatutoryFormType, values: PesticidePdfValues) {
  return `${getSampleFilePart(values)}_${getPesticideFormFilePart(formType)}.pdf`;
}

export function getAllPesticidePdfFileName(values: PesticidePdfValues) {
  const date = (formatDate(values.sampleDrawnDate) || 'Date').replace(/\//g, '-');
  return `Pesticide_Form_ALL_${getSampleFilePart(values)}_${date}.pdf`;
}

function createDocument(
  jsPDF: new (options: { orientation: 'portrait'; unit: 'mm'; format: 'a4'; compress: boolean }) => JsPdfInstance,
  title: string
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  applyDeterministicPdfMetadata(doc, title);
  doc.setProperties({ title, subject: 'Pesticide statutory sampling form', creator: 'AGRONIX' });
  return doc;
}

function drawPesticideForm(doc: JsPdfInstance, formType: PesticideStatutoryFormType, values: PesticidePdfValues) {
  const cursor = resetPage(doc);
  if (formType === 'DOCKET') {
    _docketStartPage = doc.getNumberOfPages();
    _docketContinuationTracking = true;
    _docketContinuationPages = [];
  }
  if (formType === 'VD') drawFormVD(cursor, values);
  if (formType === 'VE') drawFormVE(cursor, values);
  if (formType === 'VC') drawFormVC(cursor, values);
  if (formType === 'DOCKET') drawDocket(cursor, values);
  if (formType === 'DOCKET') {
    _docketContinuationTracking = false;
  }
}

function resetPage(doc: JsPdfInstance): PdfCursor {
  doc.setLineHeightFactor(1.25);
  doc.setFont(PDF_FONT, 'normal');
  doc.setFontSize(BODY_SIZE);
  return { doc, y: PAGE.top, contentWidth: PAGE.width - PAGE.marginX * 2 };
}

function drawFormVD(cursor: PdfCursor, values: PesticidePdfValues) {
  centeredTitle(cursor, 'V(D): FORM TO BE KEPT WITH SAMPLE IN SEALED PACKET', '[See sub-rule (1) of Rule 34]');
  address(cursor, 'To:', values.labAddress);
  cursor.y += 3;
  fieldList(cursor, [
    ['1. Name of the Insecticide', pesticideNameWithoutTrade(values), '(Common Name with active ingredient % and formulation type)'],
    ['2. Batch Number', values.batchNumber],
    ['3. Date of Manufacture', formatDate(values.manufactureDate)],
    ['4. Date of Expiry', formatDate(values.expiryDate)],
    ['5. Packing condition (original sealed/loose)', values.packingCondition],
    ['6. Quantity of the sample', values.sampleQuantity],
    ['7. Sample drawn on', formatDate(values.sampleDrawnDate)],
    ['8. Sample drawn by', inspectorLine(values)],
    ['9. Specimen seal of Insecticide Inspector/Licensee, if any', values.specimenSeal],
    ['10. Distinct mark on the sealed packet of sample', values.cdaCode],
  ]);
  cursor.y += 8;
  cursor.y += 18;
  signatureLineMixed(cursor, [{ label: 'Date:', value: formatDate(values.sampleDrawnDate) }], 'Insecticide Inspector');
  centeredSealLine(cursor, 'Insecticide Inspector');
  cursor.y += LINE_HEIGHT;
}

function drawFormVE(cursor: PdfCursor, values: PesticidePdfValues) {
  centeredTitle(cursor, 'V(E): MEMORANDUM TO INSECTICIDE ANALYST', '[See sub-rule (3) of Rule 34]');
  address(cursor, 'From:', inspectorAddress(values));
  cursor.y += 3;
  address(cursor, 'To:', values.labAddress);
  cursor.y += 6;
  paragraphWithHangingIndent(cursor, '1. The portion of sample / container described below is sent herewith for test or analysis under rule 34 of the Insecticide Rules, 1971:');
  cursor.y += 5;
  fieldList(cursor, [
    ['(a) Common name of the Insecticide', pesticideNameWithoutTrade(values), '(nominal content, type of formulation etc.)'],
    ['(b) State of packing of the sample', values.packingCondition],
    ['(c) Specimen Impression of the seal of the Inspector:', ''],
  ], 68, 6);
  cursor.y += 5;
  cursor.doc.setFont(PDF_FONT, 'normal');
  paragraphWithHangingIndentAndInlineValue(cursor, '2. The portion of sample/container has been assigned the distinct number or marked by me with the following mark:', values.cdaCode || '');
  cursor.doc.setFont(PDF_FONT, 'normal');
  paragraphWithHangingIndent(cursor, '3. A copy of this Memorandum along with a Form V (D) has been sent separately with the sample by Registered Post or by hand.');
  cursor.y += 5;
  cursor.y = Math.max(cursor.y + 12, 216);
  const resolvedMandal = sampleMandal(values);
  signatureLineMixed(cursor, [
    { label: 'Place:', value: resolvedMandal || '________________' },
    { label: 'Date:', value: formatDate(values.sampleDrawnDate) },
  ], 'Insecticide Inspector');
  centeredSealLine(cursor, 'Insecticide Inspector');
  cursor.y += LINE_HEIGHT;
}

function drawFormVC(cursor: PdfCursor, values: PesticidePdfValues) {
  cursor.y -= 6;
  cursor.doc.setLineHeightFactor(0.9);
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.setFontSize(12);
  const vcTitle = 'V(C): INTIMATION TO PERSON/LICENSEE FROM WHOM SAMPLE IS TAKEN';
  cursor.doc.text(vcTitle, PAGE.width / 2, cursor.y, { align: 'center' });
  const titleWidth = cursor.doc.getTextWidth(vcTitle);
  cursor.doc.line(PAGE.width / 2 - titleWidth / 2, cursor.y + 1.5, PAGE.width / 2 + titleWidth / 2, cursor.y + 1.5);
  cursor.y += 5;
  cursor.doc.setFontSize(BODY_SIZE);
  cursor.doc.setFont(PDF_FONT, 'normal');
  const ruleText = 'See Rule 33';
  const bracketWidth = cursor.doc.getTextWidth('[');
  const textWidth = cursor.doc.getTextWidth(ruleText);
  const totalWidth = bracketWidth * 2 + textWidth;
  const startX = PAGE.width / 2 - totalWidth / 2;
  cursor.doc.text('[', startX, cursor.y);
  cursor.doc.setFont(PDF_FONT, 'italic');
  cursor.doc.text(ruleText, startX + bracketWidth, cursor.y);
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.doc.text(']', startX + bracketWidth + textWidth, cursor.y);
  cursor.y += 6;
  cursor.doc.setFont(PDF_FONT, 'bold');
  text(cursor, 'To:');
  cursor.doc.setFont(PDF_FONT, 'normal');
  addressBlock(cursor, buildDealerAddress(values), PAGE.marginX, 2, true);
  const drawDate = splitDrawnDate(values);
  
  // Build one continuous paragraph with bold values
  const mandal = sampleMandal(values);
  const paraText = `I have this ${drawDate.day} day of month ${drawDate.month} year 20${drawDate.year} taken sample from the premises of M/s ${values.dealerName || '____________________'} (Sale/stock/distribution License number ${values.authorizationLicenseNumber || '________'} dated ${formatDate(values.licenseDate) || '________'}) situated at ${dealerLocation(values) || '...........................................................'}${mandal ? `, ${mandal}` : ''}, a sample of the insecticide specified below for the purposes of test or analysis:`;
  
  // Bold values: day, month, year, dealer name, authorization/license number, license date, dealer address, mandal
  const boldValues = [
    drawDate.day,
    drawDate.month,
    `20${drawDate.year}`,
    values.dealerName,
    values.authorizationLicenseNumber,
    formatDate(values.licenseDate),
    dealerLocation(values),
    mandal
  ].filter(Boolean);
  
  // Only adjust cursor position upward if address has actual content to prevent overlap when empty
  const hasAddressContent = values.dealerName || values.dealerAddress || values.premisesLocation || values.mandal || values.district;
  if (hasAddressContent) {
    cursor.y -= 6;
  }
  
  // Render as one continuous justified paragraph with first-line indent
  renderJustifiedParagraph(cursor, paraText, boldValues);
  
  // Add consistent spacing after paragraph before numbered items
  cursor.y += LINE_HEIGHT;
  
  // Use the field value when present. When empty, fall back to the calculated
  // value only if the user has not deliberately cleared the field.
  const stockAfter = values.stockAfterSampling?.trim()
    || (values.stockAfterSamplingManuallyEdited ? '' : calculateStockAfterSampling(values.stockPosition, values.sampleQuantity));
  // Display stock position value without appending "Units"
  const stockPositionDisplay = values.stockPosition || '';
  
  // Calculate stock breakdown for Point 12 display
  const stockBreakdown = getStockCalculationBreakdown(values.stockPosition, values.sampleQuantity);
  
  // Move point 1 up by 3 units
  cursor.y -= 3;
  
  // Use J Form spacing (lineHeight: 5.25, gap: 0.85) for compact multiline rows
  const compactFieldOptions = { lineHeight: 5.25, gap: 0.85 };
  const compactValueWideOptions = { ...compactFieldOptions, valueLineHeightFactor: 1.1 };

  // Points 1-2: use compact J Form spacing for multiline content
  fieldList(cursor, [
    ['1. Common name of the insecticide', pesticideNameWithoutTrade(values), '(Mention complete details like nominal content, formulation type, etc.)'],
    ['2. Trade name, if any', values.tradeName],
  ], 82, 0, compactFieldOptions);

  // Points 3-6: use compact J Form spacing to fix excessive gaps
  // Points 3 & 5 render their values at 1.1 line spacing between wrapped lines
  fieldList(cursor, [
    ['3. Manufactured by', values.manufacturedBy],
  ], 82, 0, compactValueWideOptions);
  fieldList(cursor, [
    ['4. Registration number', values.registrationNumber],
  ], 82, 0, compactFieldOptions);
  fieldList(cursor, [
    ['5. Marketed by', values.marketedBy],
  ], 82, 0, compactValueWideOptions);
  fieldList(cursor, [
    ['6. Manufacturing License No.', values.manufacturingLicenseNumber],
  ], 82, 0, compactFieldOptions);
  
  // Points 7-14: use default spacing
  const point12Fields: Array<[string, string, string?]> = [
    ['7. Batch number', values.batchNumber],
    ['8. Date of manufacture', formatDate(values.manufactureDate)],
    ['9. Date of expiry', formatDate(values.expiryDate)],
    ['10. Stock before sampling', stockPositionDisplay, '(Mention units)'],
    ['11. Quantity of the sample taken', values.sampleQuantity, '(Mention units)'],
  ];
  
  // Point 12: Show only the calculated balance value
  if (stockBreakdown.hasError) {
    point12Fields.push(['12. Stock after sampling', `Error: ${stockBreakdown.errorMessage}`, '(Mention units)']);
  } else {
    point12Fields.push(['12. Stock after sampling', stockAfter, '(Mention units)']);
  }
  
  point12Fields.push(
    ['13. Folio/page number of stock register', values.stockRegisterFolio],
    ['14. Any other relevant information', values.otherInformation]
  );
  
  fieldList(cursor, point12Fields, 82);
  cursor.y += 3;
  signatureLineMixed(cursor, [{ label: 'Date:', value: formatDate(values.sampleDrawnDate) }], 'Insecticide Inspector Seal');
  cursor.y += 2;
  cursor.y += 6;
  const witness1Label = '1. Signature of witness:';
  cursor.doc.text(witness1Label, PAGE.marginX, cursor.y);
  const witness1Width = cursor.doc.getTextWidth(witness1Label);
  drawBlank(cursor.doc, PAGE.marginX + witness1Width + 3, cursor.y, 80);
  cursor.y += LINE_HEIGHT + 2;
  cursor.y += 3;
  const witness2Label = '2. Signature of witness:';
  cursor.doc.text(witness2Label, PAGE.marginX, cursor.y);
  const witness2Width = cursor.doc.getTextWidth(witness2Label);
  drawBlank(cursor.doc, PAGE.marginX + witness2Width + 3, cursor.y, 80);
  cursor.y += 7;
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.text('(Received one sealed portion of sample along with a copy of this Form.)', PAGE.marginX, cursor.y);
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.y += LINE_HEIGHT + 2;
  cursor.y += 3;
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.text('Signature of the person from whom the sample is taken', PAGE.width / 2 + 23, cursor.y, { align: 'center' });
  cursor.y += 3.5;
  cursor.doc.text('with date and seal', PAGE.width / 2 + 23, cursor.y, { align: 'center' });
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.doc.setLineHeightFactor(1.25);
}

// Calculate stock after sampling with intelligent format detection and unit conversion
// Supports: Count × Pack Size, Simple Quantity, Individual Units
// Units: Weight (gms, kg), Volume (ml, litres), Count (bottles, packets, etc.)
// Exported for use in UI component for auto-calculation
export const calculateStockAfterSampling = (stockPosition: string, sampleQuantity: string): string => {
  if (!stockPosition || stockPosition.trim() === '') return '';
  if (!sampleQuantity || sampleQuantity.trim() === '') return stockPosition;

  // Unit type definitions
  type UnitType = 'weight' | 'volume' | 'count' | 'unknown';
  type ParsedQuantity = { value: number; unit: string; normalizedUnit: string; unitType: UnitType; originalUnit: string };

  // Strip filler words like "approx", "about", "approximately" from either end
  const stripFiller = (input: string): string => input
    .replace(/^(?:approx\.?|approximately|about|around|nearly|say)\s+/i, '')
    .replace(/\s+(?:approx\.?|approximately|about|around|nearly|say)\.?$/i, '')
    .trim();

  // Parse a numeric token that may be a fraction like "1/2" -> 0.5
  const parseNumericValue = (token: string): number => {
    if (token.includes('/')) {
      const parts = token.split('/').map(p => parseFloat(p.trim()));
      return parts.reduce((acc, n) => acc / n);
    }
    return parseFloat(token);
  };

  // Normalize unit to standard form
  const normalizeUnit = (unit: string): { normalized: string; type: UnitType } => {
    const u = unit.toLowerCase().trim().replace(/\.$/, '');
    
    // Weight units
    if (['g', 'gm', 'gms', 'gram', 'grams'].includes(u)) return { normalized: 'g', type: 'weight' };
    if (['mg', 'mgs'].includes(u)) return { normalized: 'mg', type: 'weight' };
    if (['kg', 'kgs', 'kilogram', 'kilograms'].includes(u)) return { normalized: 'kg', type: 'weight' };
    
    // Volume units
    if (['ml', 'mls', 'millilitre', 'millilitres', 'milliliter', 'milliliters'].includes(u)) return { normalized: 'ml', type: 'volume' };
    if (['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters'].includes(u)) return { normalized: 'l', type: 'volume' };
    
    // Count units
    if (['bottle', 'bottles', 'packet', 'packets', 'pkt', 'pkts', 'container', 'containers',
         'bag', 'bags', 'unit', 'units', 'box', 'boxes', 'can', 'cans', 'sachet', 'sachets',
         'tin', 'tins', 'jar', 'jars', 'drum', 'drums', 'pc', 'pcs',
         'lot', 'lots', 'nos', 'no', 'number', 'numbers'].includes(u)) {
      return { normalized: u, type: 'count' };
    }
    
    return { normalized: u, type: 'unknown' };
  };

  // Convert to base unit (grams for weight, ml for volume)
  const toBaseUnit = (value: number, unit: string): number => {
    const { normalized, type } = normalizeUnit(unit);
    
    if (type === 'weight') {
      if (normalized === 'kg') return value * 1000; // kg to g
      if (normalized === 'mg') return value / 1000; // mg to g
      return value; // g stays g
    }
    
    if (type === 'volume') {
      if (normalized === 'l') return value * 1000; // l to ml
      return value; // ml stays ml
    }
    
    // Count units - no conversion
    return value;
  };

  // Format a base-unit value, trimming floating-point noise
  const formatBaseValue = (baseValue: number): string => String(Math.round(baseValue * 100) / 100);

  // Format from base unit back to preferred unit
  const formatFromBase = (baseValue: number, preferredUnit: string, unitType: UnitType): string => {
    const { normalized } = normalizeUnit(preferredUnit);
    
    if (unitType === 'weight') {
      // Use kg only when the original unit was kg and the result is >= 1 kg; otherwise gms
      if (normalized === 'kg' && baseValue >= 1000) {
        const kgValue = baseValue / 1000;
        return `${formatBaseValue(kgValue)} kg`;
      }
      return `${formatBaseValue(baseValue)} gms`;
    }
    
    if (unitType === 'volume') {
      // Use litres only when the original unit was litres and the result is >= 1 litre; otherwise ml
      if (normalized === 'l' && baseValue >= 1000) {
        const lValue = baseValue / 1000;
        return `${formatBaseValue(lValue)} litres`;
      }
      return `${formatBaseValue(baseValue)} ml`;
    }
    
    // Count units - return as is
    return `${formatBaseValue(baseValue)} ${preferredUnit}`;
  };

  // Parse a single quantity with unit
  const parseQuantity = (input: string): ParsedQuantity | null => {
    const trimmed = stripFiller(input.trim().toLowerCase());
    
    // Match patterns like "1000 gms", "2 kg", "120 ml", "50 bottles", "1/2 kg", "120 gms each"
    // Also handle "1000gms", "1000 g", "0.4 kg", "750ml", etc.
    const match = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)?(?:\s+(?:each|apiece|per\s+(?:sample|pack|packet|pkt|bottle|container|bag|unit|item)))?\.?$/);
    
    if (match) {
      const value = parseNumericValue(match[1]);
      const unit = match[2] || '';
      const { normalized, type } = normalizeUnit(unit);
      
      return { value, unit, normalizedUnit: normalized, unitType: type, originalUnit: unit };
    }
    
    return null;
  };

  // Parse stock position format
  const parseStockPosition = (input: string): {
    type: 'count_pack' | 'pack_count' | 'simple' | 'count' | 'unknown';
    count?: number;
    packSize?: ParsedQuantity;
    totalQuantity?: ParsedQuantity;
    countUnit?: string;
    originalString: string;
  } => {
    const trimmed = stripFiller(input.trim());
    
    // Pattern 1: Count × Pack Size (e.g., "50 × 120 gms", "50x120ml", "50 * 120 g",
    // "50 * (120 ml)", "50 nos x 120 gms", "50 packets of 120 gms", "2 dozen × 500 ml")
    // Match: number, optional count descriptor, separator (×, x, *, or "of"), optional "(", number, unit, optional ")"
    const countPackMatch = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*(?:(?:nos?|numbers?|pkts?|boxes?|bottles?|packets?|containers?|bags?|units?|pcs?|lots?)\b\.?\s*)?(?:(?:[×x*@]|\/(?=[\s(])|\bof\s+(?:each|apiece)\b|\bof\b|\beach\b)\s*|\()\s*\(?\s*(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)?(?:\s+(?:each|apiece))?\s*\)?\s*$/i);
    if (countPackMatch) {
      const count = parseNumericValue(countPackMatch[1]);
      const packValue = parseNumericValue(countPackMatch[2]);
      const packUnit = countPackMatch[3] || '';
      const { normalized, type } = normalizeUnit(packUnit);
      
      return {
        type: 'count_pack',
        count,
        packSize: { value: packValue, unit: packUnit, normalizedUnit: normalized, unitType: type, originalUnit: packUnit },
        originalString: trimmed
      };
    }
    
    // Pattern 1b: Pack Size × Count, reversed order (e.g., "250 ml * 19", "250ml × 19",
    // "120 gms x 50") — quantity+unit first, then the number of packs
    const packCountMatch = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)\s*(?:[×x*@]|\bof\b)\s*(\d+(?:\.\d+)?)\s*$/i);
    if (packCountMatch) {
      const packValue = parseNumericValue(packCountMatch[1]);
      const packUnit = packCountMatch[2] || '';
      const count = parseNumericValue(packCountMatch[3]);
      const { normalized, type } = normalizeUnit(packUnit);

      // Only treat weight/volume units as pack sizes; count units stay ambiguous
      if (type === 'weight' || type === 'volume') {
        return {
          type: 'pack_count',
          count,
          packSize: { value: packValue, unit: packUnit, normalizedUnit: normalized, unitType: type, originalUnit: packUnit },
          originalString: trimmed
        };
      }
    }

    // Pattern 2: Count with unit (e.g., "50 bottles", "100 packets", "50 containers", "2 dozen")
    const countMatch = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)$/);
    if (countMatch) {
      const count = parseNumericValue(countMatch[1]);
      const unit = countMatch[2];
      const { type } = normalizeUnit(unit);
      
      if (type === 'count') {
        return {
          type: 'count',
          count,
          countUnit: unit,
          originalString: trimmed
        };
      }
    }
    
    // Pattern 3: Simple quantity (e.g., "1000 gms", "1 kg", "5 litres", "750 ml", "1/2 kg")
    const simpleMatch = trimmed.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)?$/);
    if (simpleMatch) {
      const value = parseNumericValue(simpleMatch[1]);
      const unit = simpleMatch[2] || '';
      const { normalized, type } = normalizeUnit(unit);
      
      if (type !== 'unknown' || unit === '') {
        return {
          type: 'simple',
          totalQuantity: { value, unit, normalizedUnit: normalized, unitType: type, originalUnit: unit },
          originalString: trimmed
        };
      }
    }
    
    // Fallback: try to parse as simple number
    const fallbackMatch = trimmed.match(/^(\d+)(.*)$/);
    if (fallbackMatch) {
      const quantity = parseInt(fallbackMatch[1], 10);
      const rest = fallbackMatch[2] || '';
      return {
        type: 'simple',
        totalQuantity: { value: quantity, unit: rest.trim(), normalizedUnit: rest.trim().toLowerCase(), unitType: 'unknown', originalUnit: rest.trim() },
        originalString: trimmed
      };
    }
    
    return { type: 'unknown', originalString: trimmed };
  };

  // Parse sample quantity, supporting an explicit multiplier
  // e.g. "120 gms", "120 gms * 3", "1000*3", "750 ml × 3", "3 x 120 gms", "3*750ml"
  const sampleTrimmed = stripFiller(sampleQuantity.trim());
  const sampleMultMatch = sampleTrimmed.match(/^(.*?)[\s]*[×x*@][\s]*(\d+(?:\.\d+)?)\s*$/);
  const samplePrefixMatch = sampleTrimmed.match(/^(\d+(?:\.\d+)?)\s*[×x*@]\s*(.+)$/);
  let sampleBaseInput = sampleTrimmed;
  let explicitMultiplier: number | null = null;
  if (sampleMultMatch) {
    const base = sampleMultMatch[1].trim();
    const mult = parseFloat(sampleMultMatch[2]);
    if (base && !Number.isNaN(mult) && mult > 0) {
      sampleBaseInput = base;
      explicitMultiplier = mult;
    }
  } else if (samplePrefixMatch) {
    // Prefix form: "3 x 120 gms" -> multiplier 3, quantity "120 gms"
    const mult = parseFloat(samplePrefixMatch[1]);
    const rest = samplePrefixMatch[2].trim();
    if (rest && !Number.isNaN(mult) && mult > 0) {
      sampleBaseInput = rest;
      explicitMultiplier = mult;
    }
  }
  const sampleParsed = parseQuantity(sampleBaseInput);
  if (!sampleParsed) {
    // Fallback to original logic if parsing fails
    const stockMatch = stockPosition.trim().match(/^(\d+)(.*)$/);
    if (stockMatch) {
      const quantity = parseInt(stockMatch[1], 10);
      const rest = stockMatch[2] || '';
      const newQuantity = Math.max(0, quantity - 3);
      return `${newQuantity}${rest}`;
    }
    return '';
  }

  // Validate sample quantity > 0
  if (sampleParsed.value <= 0) {
    return 'Error: Sample quantity must be greater than zero';
  }

  // Parse stock position
  const stockParsed = parseStockPosition(stockPosition);
  
  if (stockParsed.type === 'unknown') {
    // Fallback to original logic
    const stockMatch = stockPosition.trim().match(/^(\d+)(.*)$/);
    if (stockMatch) {
      const quantity = parseInt(stockMatch[1], 10);
      const rest = stockMatch[2] || '';
      const newQuantity = Math.max(0, quantity - 3);
      return `${newQuantity}${rest}`;
    }
    return '';
  }

  // Calculate total quantity drawn.
  // Default: sample quantity × 3 (three representative samples).
  // If the user already entered an explicit multiplier (e.g. "1000*3"),
  // use it as-is instead of multiplying by 3 again.
  const sampleInBase = toBaseUnit(sampleParsed.value, sampleParsed.unit);
  const totalDrawn = sampleInBase * (explicitMultiplier ?? 3);

  // Handle different stock position types
  if (stockParsed.type === 'count_pack' && stockParsed.count !== undefined && stockParsed.packSize) {
    // Count × Pack Size: deduct 3 packs, keep pack size
    const newCount = Math.max(0, stockParsed.count - 3);
    const packSizeDisplay = `${stockParsed.packSize.value} ${stockParsed.packSize.unit}`.trim();
    return `${newCount} × ${packSizeDisplay}`;
  }

  if (stockParsed.type === 'pack_count' && stockParsed.count !== undefined && stockParsed.packSize) {
    // Pack Size × Count (reversed order): deduct 3 packs, keep original order
    const newCount = Math.max(0, stockParsed.count - 3);
    const packSizeDisplay = `${stockParsed.packSize.value} ${stockParsed.packSize.unit}`.trim();
    return `${packSizeDisplay} × ${newCount}`;
  }

  if (stockParsed.type === 'count' && stockParsed.count !== undefined && stockParsed.countUnit) {
    // Count with unit (bottles, packets, etc.): deduct 3 units
    // Check if sample quantity matches the count unit
    const sampleUnitNormalized = normalizeUnit(sampleParsed.unit).normalized;
    const stockUnitNormalized = normalizeUnit(stockParsed.countUnit).normalized;
    
    // If sample is in same count unit, deduct 3
    if (sampleUnitNormalized === stockUnitNormalized || sampleParsed.unitType === 'count') {
      const newCount = Math.max(0, stockParsed.count - 3);
      return `${newCount} ${stockParsed.countUnit}`;
    }
    
    // Incompatible units (e.g. "68 bottles" stock with "120 gms" sample):
    // fall back to the legacy leading-number minus 3 behaviour
    const legacyMatch = stockPosition.trim().match(/^(\d+)(.*)$/);
    if (legacyMatch) {
      const quantity = parseInt(legacyMatch[1], 10);
      const rest = legacyMatch[2] || '';
      return `${Math.max(0, quantity - 3)}${rest}`;
    }
    return 'Error: Cannot convert sample quantity to count units. Please specify pack size.';
  }

  if (stockParsed.type === 'simple' && stockParsed.totalQuantity) {
    // Simple quantity: deduct total drawn from stock
    const stockInBase = toBaseUnit(stockParsed.totalQuantity.value, stockParsed.totalQuantity.unit);
    
    // Check unit compatibility
    const stockUnitType = stockParsed.totalQuantity.unitType;
    const sampleUnitType = sampleParsed.unitType;
    
    // Weight and volume cannot be mixed
    if ((stockUnitType === 'weight' && sampleUnitType === 'volume') || 
        (stockUnitType === 'volume' && sampleUnitType === 'weight')) {
      return 'Error: Cannot mix weight and volume units';
    }
    
    // Count units cannot be mixed with weight/volume
    if ((stockUnitType === 'count' && (sampleUnitType === 'weight' || sampleUnitType === 'volume')) ||
        ((stockUnitType === 'weight' || stockUnitType === 'volume') && sampleUnitType === 'count')) {
      return 'Error: Cannot mix count units with weight/volume units';
    }
    
    // Calculate balance
    const balanceInBase = Math.max(0, stockInBase - totalDrawn);
    
    // Check if stock is insufficient
    if (stockInBase < totalDrawn) {
      return 'Error: Insufficient stock for sampling';
    }
    
    // Format result
    return formatFromBase(balanceInBase, stockParsed.totalQuantity.originalUnit, stockUnitType);
  }

  // Fallback
  return '';
};

// Derive an informational kg/litres equivalent from a calculated balance string.
// Returns undefined when no meaningful conversion exists (count units, errors, already-large units).
const getBalanceStockEquivalent = (balance: string): string | undefined => {
  if (!balance || balance.startsWith('Error:')) return undefined;

  const fmt = (v: number): string => String(Math.round(v * 100) / 100);

  // Convert a value+unit to base units (grams for weight, ml for volume)
  const toBase = (value: number, unit: string): { base: number; type: 'weight' | 'volume' } | null => {
    const u = unit.toLowerCase().trim().replace(/\.$/, '');
    if (['g', 'gm', 'gms', 'gram', 'grams'].includes(u)) return { base: value, type: 'weight' };
    if (['mg', 'mgs'].includes(u)) return { base: value / 1000, type: 'weight' };
    if (['kg', 'kgs', 'kilogram', 'kilograms'].includes(u)) return { base: value * 1000, type: 'weight' };
    if (['ml', 'mls', 'millilitre', 'millilitres', 'milliliter', 'milliliters'].includes(u)) return { base: value, type: 'volume' };
    if (['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters'].includes(u)) return { base: value * 1000, type: 'volume' };
    return null;
  };

  const isLargeWeightUnit = (u: string) => ['kg', 'kgs', 'kilogram', 'kilograms'].includes(u.toLowerCase().trim().replace(/\.$/, ''));
  const isLargeVolumeUnit = (u: string) => ['l', 'ltr', 'ltrs', 'litre', 'litres', 'liter', 'liters'].includes(u.toLowerCase().trim().replace(/\.$/, ''));

  // Count × pack size result, e.g. "47 × 120 gms" -> total 5640 g -> "5.64 kg"
  const countPackMatch = balance.match(/^(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (countPackMatch) {
    const count = parseFloat(countPackMatch[1]);
    const packValue = parseFloat(countPackMatch[2]);
    const packUnit = countPackMatch[3];
    const parsed = toBase(packValue, packUnit);
    if (!parsed) return undefined;
    const totalBase = count * parsed.base;
    return parsed.type === 'weight' ? `${fmt(totalBase / 1000)} kg` : `${fmt(totalBase / 1000)} litres`;
  }

  // Reversed count × pack size result, e.g. "250 ml × 16" -> total 4000 ml -> "4 litres"
  const packCountMatch = balance.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)\s*×\s*(\d+(?:\.\d+)?)$/);
  if (packCountMatch) {
    const packValue = parseFloat(packCountMatch[1]);
    const packUnit = packCountMatch[2];
    const count = parseFloat(packCountMatch[3]);
    const parsed = toBase(packValue, packUnit);
    if (!parsed) return undefined;
    const totalBase = count * parsed.base;
    return parsed.type === 'weight' ? `${fmt(totalBase / 1000)} kg` : `${fmt(totalBase / 1000)} litres`;
  }

  // Simple quantity result, e.g. "640 gms" -> "0.64 kg", "12750 ml" -> "12.75 litres"
  const simpleMatch = balance.match(/^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)$/);
  if (simpleMatch) {
    const value = parseFloat(simpleMatch[1]);
    const unit = simpleMatch[2];
    const parsed = toBase(value, unit);
    if (!parsed) return undefined;
    // Skip when the display already uses the large unit (would be identical info)
    if (parsed.type === 'weight' && isLargeWeightUnit(unit)) return undefined;
    if (parsed.type === 'volume' && isLargeVolumeUnit(unit)) return undefined;
    return parsed.type === 'weight' ? `${fmt(parsed.base / 1000)} kg` : `${fmt(parsed.base / 1000)} litres`;
  }

  return undefined;
};

// Get detailed calculation breakdown for Point 12 display
export const getStockCalculationBreakdown = (stockPosition: string, sampleQuantity: string): {
  originalStock: string;
  sampleDrawn: string;
  balanceStock: string;
  balanceStockInfo?: string;
  hasError: boolean;
  errorMessage?: string;
} => {
  const result = {
    originalStock: stockPosition || '',
    sampleDrawn: '',
    balanceStock: '',
    balanceStockInfo: undefined as string | undefined,
    hasError: false,
    errorMessage: undefined as string | undefined
  };

  if (!stockPosition || !sampleQuantity) return result;

  // Calculate sample drawn display (quantity × 3, or explicit multiplier if present)
  const sampleTrimmed = sampleQuantity.trim()
    .replace(/^(?:approx\.?|approximately|about|around|nearly|say)\s+/i, '')
    .replace(/\s+(?:approx\.?|approximately|about|around|nearly|say)\.?$/i, '')
    .trim();
  const sampleMultMatch = sampleTrimmed.match(/^(.*?)[\s]*[×x*@][\s]*(\d+(?:\.\d+)?)\s*$/);
  const samplePrefixMatch = sampleTrimmed.match(/^(\d+(?:\.\d+)?)\s*[×x*@]\s*(.+)$/);
  let sampleBaseInput = sampleTrimmed;
  let explicitMultiplier: number | null = null;
  if (sampleMultMatch) {
    const base = sampleMultMatch[1].trim();
    const mult = parseFloat(sampleMultMatch[2]);
    if (base && !Number.isNaN(mult) && mult > 0) {
      sampleBaseInput = base;
      explicitMultiplier = mult;
    }
  } else if (samplePrefixMatch) {
    const mult = parseFloat(samplePrefixMatch[1]);
    const rest = samplePrefixMatch[2].trim();
    if (rest && !Number.isNaN(mult) && mult > 0) {
      sampleBaseInput = rest;
      explicitMultiplier = mult;
    }
  }
  const sampleParsed = sampleBaseInput.match(/^(\d+(?:\.\d+)?(?:\s*\/\s*\d+(?:\.\d+)?)?)\s*([a-zA-Z]+)?$/);
  if (sampleParsed) {
    const rawValue = sampleParsed[1];
    const sampleValue = rawValue.includes('/')
      ? rawValue.split('/').map(p => parseFloat(p.trim())).reduce((acc, n) => acc / n)
      : parseFloat(rawValue);
    const sampleUnit = sampleParsed[2] || '';
    const multiplier = explicitMultiplier ?? 3;
    const totalDrawn = Math.round(sampleValue * multiplier * 100) / 100;
    result.sampleDrawn = `${sampleValue}${sampleUnit ? ' ' + sampleUnit : ''} × ${multiplier} = ${totalDrawn}${sampleUnit ? ' ' + sampleUnit : ''}`;
  } else {
    result.sampleDrawn = explicitMultiplier !== null
      ? `${sampleQuantity} = ${sampleQuantity}`
      : `${sampleQuantity} × 3`;
  }

  // Calculate balance
  const balance = calculateStockAfterSampling(stockPosition, sampleQuantity);
  
  // Check if it's an error
  if (balance.startsWith('Error:')) {
    result.hasError = true;
    result.errorMessage = balance.replace('Error: ', '');
    result.balanceStock = '';
  } else {
    result.balanceStock = balance;
    result.balanceStockInfo = getBalanceStockEquivalent(balance);
  }

  return result;
};

function subItemField(cursor: PdfCursor, mainLabel: string, subItems: Array<[string, string]>, labelWidth = 74) {
  const x = PAGE.marginX;
  const indent = 8;
  const colonX = x + labelWidth + 1;
  const valueX = colonX + 4;
  
  // Calculate total height needed for the entire subItemField
  // Main label + spacing + each sub-item
  let totalHeight = LINE_HEIGHT + 2; // Main label + spacing
  subItems.forEach(([, subValue]) => {
    const availableValueWidth = PAGE.width - valueX - PAGE.marginX;
    const valueLines = split(cursor, subValue || '', availableValueWidth);
    totalHeight += Math.max(valueLines.length, 1) * LINE_HEIGHT + 0.2; // Reduced spacing between sub-items
  });
  totalHeight += 2; // Final spacing
  
  // Ensure the entire subItemField fits on the current page
  // If not, move to the next page to prevent splitting
  ensure(cursor, totalHeight);
  
  // Render main label
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.doc.text(mainLabel, x, cursor.y);
  cursor.y += LINE_HEIGHT;
  
  // Render each sub-item with colon aligned to main fields
  subItems.forEach(([subLabel, subValue]) => {
    const subLabelX = x + indent;
    const availableValueWidth = PAGE.width - valueX - PAGE.marginX;
    
    cursor.doc.text(subLabel, subLabelX, cursor.y);
    cursor.doc.text(':', colonX, cursor.y);
    
    const valueLines = split(cursor, subValue || '', availableValueWidth);
    cursor.doc.text(valueLines, valueX, cursor.y);
    
    cursor.y += Math.max(valueLines.length, 1) * LINE_HEIGHT + 0.2; // Reduced spacing between sub-items
  });
  
  cursor.y += 2;
}

function drawDocket(cursor: PdfCursor, values: PesticidePdfValues) {
  cursor.doc.setLineHeightFactor(0.9);
  const resolvedDistrict = values.district === 'Others' ? values.manualDistrict : values.district;
  const resolvedMandal = sampleMandal(values);
  
  // Use Q.C.I. SEAL PARTICULARS value directly
  const qciSealValue = values.qciSealParticulars;
  // Map Quantity Drawn for Analysis to Quantity of Sample Drawn
  const sampleQuantityAnalysis = values.sampleQuantity || values.sampleQuantityAnalysis;
  // Format invoice particulars as "No: [invoiceNumber], Dt: [invoiceDate]"
  const invoiceParticularsFormatted = [
    values.invoiceNumber ? `No: ${values.invoiceNumber}` : '',
    values.invoiceDate ? `Dt: ${formatDate(values.invoiceDate)}` : ''
  ].filter(Boolean).join(', ');
  // Format stock receipt details as "[stockReceiptDate] from [distributorName]"
  const stockReceiptDetailsFormatted = [
    values.stockReceiptDate ? formatDate(values.stockReceiptDate) : '',
    values.distributorName ? `from ${values.distributorName}` : ''
  ].filter(Boolean).join(' ');
  // Format dealer name with mandal
  const dealerWithMandal = resolvedMandal ? `${values.dealerName}, ${resolvedMandal}` : values.dealerName;
  // Full dealer address (name + address + premises + mandal + district-pincode), as in the statutory forms
  const dealerFullAddress = buildDealerAddress(values) || dealerWithMandal;
  
  cursor.y -= 6;
  centeredTitle(cursor, 'DOCKET SHEET');
  // Move content up by 5pt (approximately 1.76mm) starting from Point 1
  cursor.y -= 5;
  fieldList(cursor, [
    ['1. Name of the District', resolvedDistrict],
  ], 82);
  
  // Sample drawn by with sub-items
  subItemField(cursor, '2. Sample drawn by', [
    ['a) Name', values.officerName],
    ['b) Designation', designationLine(values)],
  ], 82);
  
  // Name of the Chemical with sub-items
  subItemField(cursor, '3. Name of the Chemical', [
    ['a) Trade Name', values.tradeName],
    ['b) Technical Name', sanitizeTechnicalName(values.technicalName) || values.insecticideCommonName],
  ], 82);
  
  const normalizedValues = normalizeActiveIngredients(values);
  let formattedActiveIngredient = formatActiveIngredientsForDisplay(
    normalizedValues.activeIngredients,
    normalizedValues.activeIngredient
  );

  // Normalize units before % to after % for the docket sheet display
  formattedActiveIngredient = formattedActiveIngredient.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)\s+(\d+(?:\.\d+)?)%/gi, '$2% $1');

  // Remove duplicate % signs (e.g., "50% %" → "50%")
  formattedActiveIngredient = formattedActiveIngredient.replace(/%\s*%/g, '%');

  // Add formulation type to Guaranteed of % ai
  const formulationType = values.formulationType === 'Others'
    ? values.manualFormulationType?.trim() || ''
    : values.formulationType?.trim() || '';
  // Remove trailing % from formulation type to avoid duplicate (e.g., w/w% -> w/w)
  const formulationTypeCleaned = formulationType?.replace(/%$/, '') || '';

  // For combination products, check if formulation type is already present in the display
  // to avoid duplicates like "WP WP"
  // For single products, use intelligent deduplication to avoid duplicates like "50% EC EC"
  const isComboForGuaranteed = isCombinationProductFromActiveIngredient(values.activeIngredient) && isCombinationProduct(values.technicalName);
  let guaranteedWithFormulation: string;
  if (isComboForGuaranteed) {
    if (formulationTypeCleaned) {
      const formulationUpper = formulationTypeCleaned.toUpperCase();
      const hasFormulation = formattedActiveIngredient.toUpperCase().includes(formulationUpper);
      guaranteedWithFormulation = hasFormulation ? formattedActiveIngredient : `${formattedActiveIngredient} ${formulationTypeCleaned}`.trim();
    } else {
      guaranteedWithFormulation = formattedActiveIngredient;
    }
  } else {
    // Use intelligent deduplication for single products
    // Pass formattedActiveIngredient as activeIngredient, not tradeName
    guaranteedWithFormulation = formulationTypeCleaned
      ? buildPesticideProductDescription('', formattedActiveIngredient, formulationTypeCleaned)
      : formattedActiveIngredient;
  }
  
  // Build the field list for items 4-20
  const mainFields: Array<[string, string, string?]> = [
    ['4. Guaranteed of % ai', guaranteedWithFormulation],
    ['5. Qty. of sample drawn for analysis', sampleQuantityAnalysis],
    ['6. Name of the dealer from whom the sample drawn', dealerFullAddress],
    ['7. Name of the Distributor', values.distributorName],
    ['8. Name of the Manufacturer', values.manufacturedBy],
    ['9. Batch Number', values.batchNumber],
    ['10. Date Manufacturing', formatDate(values.manufactureDate)],
    ['11. Date of Expiry', formatDate(values.expiryDate)],
    ['12. Date of Drawl of Sample', formatDate(values.sampleDrawnDate)],
    ['13. Date of receipt of stock by the dealer and from whom received', stockReceiptDetailsFormatted],
    ['14. Particulars of Invoice', invoiceParticularsFormatted],
    ['15. Stock position of batch at the time of drawl of sample', values.stockPosition],
    ['16. Code No. of A.O./A.D.A./D.D.A.', values.sampleSerialNumber],
    ['17. Q.C.I. Seal Particulars', qciSealValue],
    ['18. C.A. Seal Particulars', values.cdaCode],
    ['19. Name of the P.T.L.to which sent For analysis', values.ptlNameMode === 'default' ? 'Pesticide Testing Laboratory & Coding Centre,\nSAMETI Complex, Old Malakpet,Hyd-500036.' : ''],
    ['20. Date of Dispatch', formatDate(values.dispatchDate)],
  ];
  
  // Use J Form spacing (lineHeight: 5.25, gap: 0.85) for compact multiline rows
  const compactFieldOptions = { lineHeight: 5.25, gap: 0.85 };
  const compactValueWideOptions = { ...compactFieldOptions, valueLineHeightFactor: 1.1 };

  // Check if we're near the end of the page before rendering the last few fields
  // If we have less than 40mm remaining, move to next page to prevent awkward pagination
  if (cursor.y > PAGE.bottom - 40) {
    cursor.doc.addPage();
    cursor.y = PAGE.top;
    if (_docketContinuationTracking) {
      _docketContinuationPages.push(cursor.doc.getNumberOfPages());
      cursor.y = DOCKET_CONTENT_START_Y;
    }
  }

  // Render fields 4-5: default spacing
  fieldList(cursor, mainFields.slice(0, 2), 82);

  // Render fields 6-9: compact J Form spacing for multiline addresses
  // Fields 6, 7 & 8 render their values at 1.1 line spacing between wrapped lines
  fieldList(cursor, mainFields.slice(2, 5), 82, 0, compactValueWideOptions);
  fieldList(cursor, mainFields.slice(5, 6), 82, 0, compactFieldOptions);

  // Render fields 10-12: default spacing
  fieldList(cursor, mainFields.slice(6, 9), 82);

  // Render fields 13-14: compact J Form spacing for multiline content
  // Field 13 renders its value at 1.1 line spacing between wrapped lines
  fieldList(cursor, mainFields.slice(9, 10), 82, 0, compactValueWideOptions);
  fieldList(cursor, mainFields.slice(10, 11), 82, 0, compactFieldOptions);

  // Render field 15: default spacing
  fieldList(cursor, mainFields.slice(11, 12), 82);

  // Field 16: gap below matches field 17's gap so spacing around point 17 is even
  fieldList(cursor, mainFields.slice(12, 13), 82, 0, { gap: 1.6 });

  // Field 17 (Q.C.I. Seal Particulars): slightly larger spacing to accommodate the metallic seal entry
  fieldList(cursor, mainFields.slice(13, 14), 82, 0, { lineHeight: 6.5, gap: 1.6, valueLineHeightFactor: 1.3 });

  // Field 18: default spacing
  fieldList(cursor, mainFields.slice(14, 15), 82);

  // Field 19 (P.T.L. address): 1.2 line spacing between wrapped lines
  fieldList(cursor, mainFields.slice(15, 16), 82, 0, { valueLineHeightFactor: 1.2 });

  // Render field 20: default spacing
  fieldList(cursor, mainFields.slice(16), 82);
  
  cursor.y += 9;
  signatureLine(cursor, '', 'Signature of Insecticide Inspector');
  cursor.doc.setLineHeightFactor(1.25);
}

function centeredTitle(cursor: PdfCursor, title: string, subtitle = '') {
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.setFontSize(TITLE_SIZE);
  cursor.doc.text(title, PAGE.width / 2, cursor.y, { align: 'center' });
  const titleWidth = cursor.doc.getTextWidth(title);
  cursor.doc.line(PAGE.width / 2 - titleWidth / 2, cursor.y + 1.5, PAGE.width / 2 + titleWidth / 2, cursor.y + 1.5);
  cursor.y += 8;
  if (subtitle) {
    cursor.doc.setFontSize(BODY_SIZE);
    cursor.doc.setFont(PDF_FONT, 'normal');
    // Format subtitle with normal brackets and italic text
    if (subtitle.startsWith('[') && subtitle.endsWith(']')) {
      const innerText = subtitle.slice(1, -1);
      const bracketWidth = cursor.doc.getTextWidth('[');
      const textWidth = cursor.doc.getTextWidth(innerText);
      const totalWidth = bracketWidth * 2 + textWidth;
      const startX = PAGE.width / 2 - totalWidth / 2;
      cursor.doc.text('[', startX, cursor.y);
      cursor.doc.setFont(PDF_FONT, 'italic');
      cursor.doc.text(innerText, startX + bracketWidth, cursor.y);
      cursor.doc.setFont(PDF_FONT, 'normal');
      cursor.doc.text(']', startX + bracketWidth + textWidth, cursor.y);
    } else {
      cursor.doc.text(subtitle, PAGE.width / 2, cursor.y, { align: 'center' });
    }
    cursor.y += 12;
  } else {
    cursor.y += 8;
  }
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.doc.setFontSize(BODY_SIZE);
}

function fieldList(cursor: PdfCursor, rows: Array<[string, string, string?]>, labelWidth = 74, xOffset = 0, options: { lineHeight?: number; gap?: number; valueLineHeightFactor?: number } = {}) {
  rows.forEach(([label, value, note]) => {
    // Check if we're near the end of the page before rendering each field
    // If we have less than 25mm remaining, move to next page to prevent awkward pagination
    // This ensures that if an item doesn't fit, it moves to the next page with proper spacing
    if (cursor.y > PAGE.bottom - 25) {
      cursor.doc.addPage();
      cursor.y = PAGE.top;
      if (_docketContinuationTracking) {
        _docketContinuationPages.push(cursor.doc.getNumberOfPages());
        cursor.y = DOCKET_CONTENT_START_Y;
      }
    }
    fieldRow(cursor, label, value, note || '', labelWidth, xOffset, options);
  });
}

function fieldRow(cursor: PdfCursor, label: string, value: string, note = '', labelWidth = 74, xOffset = 0, options: { lineHeight?: number; gap?: number; valueLineHeightFactor?: number } = {}) {
  const x = PAGE.marginX + xOffset;
  const valueX = x + labelWidth + 5;
  const available = PAGE.width - valueX - PAGE.marginX;
  const valueLines = split(cursor, value || '', available);

  // Use custom lineHeight/gap if provided, otherwise use defaults
  const rowLineHeight = options.lineHeight ?? LINE_HEIGHT;
  const rowGap = options.gap ?? 0.2;
  const valueLineHeightFactor = options.valueLineHeightFactor;
  
  // Handle hanging indent for multi-line labels (both numbered and sub-point labels)
  const labelMatch = label.match(/^(\d+\.\s+|\([a-z]\)\s*)(.*)$/);
  let serialNumber = '';
  let labelText = label;
  let serialWidth = 0;
  
  if (labelMatch) {
    serialNumber = labelMatch[1];
    labelText = labelMatch[2];
    serialWidth = cursor.doc.getTextWidth(serialNumber);
  }
  
  const availableLabelWidth = labelWidth - serialWidth;
  const labelLines = split(cursor, labelText, availableLabelWidth);
  
  // Calculate note lines separately with font 10
  let noteLines: string[] = [];
  let noteHeight = 0;
  if (note) {
    const originalFontSize = cursor.doc.getFontSize();
    cursor.doc.setFontSize(10);
    noteLines = split(cursor, note, availableLabelWidth);
    noteHeight = noteLines.length * 4.5; // Tighter spacing for helper text
    cursor.doc.setFontSize(originalFontSize);
  }
  
  // Wrapped lines render at the font's actual pitch (fontSize * lineHeightFactor),
  // not the row's lineHeight — reserve only what is actually rendered so multi-line
  // values do not create blank space below the row.
  const scaleFactor = cursor.doc.internal.scaleFactor;
  const renderedLinePitch = (cursor.doc.getFontSize() * (cursor.doc.getLineHeightFactor() || 1.15)) / scaleFactor;
  const valueLinePitch = (cursor.doc.getFontSize() * (valueLineHeightFactor ?? (cursor.doc.getLineHeightFactor() || 1.15))) / scaleFactor;
  const blockHeight = (lineCount: number, pitch = renderedLinePitch) => (lineCount <= 1 ? rowLineHeight : rowLineHeight + (lineCount - 1) * pitch);
  const leftHeight = blockHeight(Math.max(labelLines.length, 1)) + noteHeight;
  const rightHeight = blockHeight(Math.max(valueLines.length, 1), valueLinePitch);
  const totalHeight = Math.max(leftHeight, rightHeight) + rowGap;
  
  // Page-break handling: ensure the entire row fits on the current page
  // If not, move to the next page to prevent splitting
  ensure(cursor, totalHeight);
  
  const y = cursor.y;
  
  // Render serial number separately if exists
  if (serialNumber) {
    cursor.doc.text(serialNumber, x, y);
  }
  
  // Render label lines with hanging indent
  const labelStartX = x + serialWidth;
  cursor.doc.text(labelLines, labelStartX, y);
  cursor.doc.text(':', x + labelWidth + 1, y);
  
  // Render note with font 10 on new line
  if (noteLines.length > 0) {
    const originalFontSize = cursor.doc.getFontSize();
    cursor.doc.setFontSize(10);
    cursor.doc.text(noteLines, labelStartX, y + (labelLines.length - 1) * renderedLinePitch + 4.5);
    cursor.doc.setFontSize(originalFontSize);
  }
  
  if (valueLines.length) {
    if (valueLineHeightFactor != null) {
      const originalFactor = cursor.doc.getLineHeightFactor() || 1.15;
      cursor.doc.setLineHeightFactor(valueLineHeightFactor);
      cursor.doc.text(valueLines, valueX, y);
      cursor.doc.setLineHeightFactor(originalFactor);
    } else {
      cursor.doc.text(valueLines, valueX, y);
    }
  } else {
    drawBlank(cursor.doc, valueX, y, available);
  }
  cursor.y += totalHeight;
}

function address(cursor: PdfCursor, label: string, value: string) {
  cursor.doc.setFont(PDF_FONT, 'bold');
  text(cursor, label);
  addressBlock(cursor, value, PAGE.marginX + 8, 4, true);
}

function addressBlock(cursor: PdfCursor, value: string, x: number, minRows: number, bold = false) {
  const lines = split(cursor, value || '', PAGE.width - PAGE.marginX - x);
  cursor.doc.setFont(PDF_FONT, bold ? 'bold' : 'normal');
  // Increase line spacing by 0.1 for address lines
  const originalLineHeightFactor = cursor.doc.getLineHeightFactor() || 1.15;
  cursor.doc.setLineHeightFactor(originalLineHeightFactor + 0.1);
  if (lines.length && lines.join('').trim()) {
    ensure(cursor, Math.max(lines.length, minRows) * LINE_HEIGHT);
    cursor.doc.text(lines, x, cursor.y);
  } else {
    ensure(cursor, minRows * LINE_HEIGHT);
    for (let i = 0; i < minRows; i += 1) drawBlank(cursor.doc, x, cursor.y + i * LINE_HEIGHT, 72);
  }
  cursor.doc.setLineHeightFactor(originalLineHeightFactor);
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.y += Math.max(lines.length || 0, minRows) * LINE_HEIGHT + 2;
}

function signatureLine(cursor: PdfCursor, left: string, right: string) {
  ensure(cursor, LINE_HEIGHT * 2, true);
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.text(left, PAGE.marginX, cursor.y);
  cursor.doc.text(right, PAGE.width - PAGE.marginX, cursor.y, { align: 'right' });
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.y += LINE_HEIGHT;
}

function signatureLineMixed(cursor: PdfCursor, leftLines: { label: string; value: string }[], right: string) {
  ensure(cursor, LINE_HEIGHT * 2, true);
  cursor.doc.setFont(PDF_FONT, 'bold');
  cursor.doc.text(right, PAGE.width - PAGE.marginX, cursor.y, { align: 'right' });
  leftLines.forEach((line, i) => {
    const y = cursor.y + i * LINE_HEIGHT;
    cursor.doc.setFont(PDF_FONT, 'bold');
    cursor.doc.text(line.label, PAGE.marginX, y);
    const labelWidth = cursor.doc.getTextWidth(line.label);
    cursor.doc.setFont(PDF_FONT, 'normal');
    cursor.doc.text(line.value, PAGE.marginX + labelWidth + 2, y);
  });
  cursor.doc.setFont(PDF_FONT, 'normal');
  cursor.y += LINE_HEIGHT;
}

function centeredSealLine(cursor: PdfCursor, rightText: string) {
  const centerX = PAGE.width - PAGE.marginX - cursor.doc.getTextWidth(rightText) / 2;
  cursor.doc.text('(Signature & seal)', centerX, cursor.y, { align: 'center' });
}

function paragraph(cursor: PdfCursor, value: string) {
  const lines = split(cursor, value, cursor.contentWidth);
  ensure(cursor, lines.length * LINE_HEIGHT + 2);
  cursor.doc.text(lines, PAGE.marginX, cursor.y);
  cursor.y += lines.length * LINE_HEIGHT + 2;
}

function paragraphWithHangingIndent(cursor: PdfCursor, value: string) {
  const labelMatch = value.match(/^(\d+\.\s+)(.*)$/);
  if (!labelMatch) {
    paragraph(cursor, value);
    return;
  }
  
  const serialNumber = labelMatch[1];
  const labelText = labelMatch[2];
  const serialWidth = cursor.doc.getTextWidth(serialNumber);
  const availableWidth = cursor.contentWidth - serialWidth;
  
  const labelLines = split(cursor, labelText, availableWidth);
  ensure(cursor, labelLines.length * LINE_HEIGHT + 2);
  
  cursor.doc.text(serialNumber, PAGE.marginX, cursor.y);
  cursor.doc.text(labelLines, PAGE.marginX + serialWidth, cursor.y);
  cursor.y += labelLines.length * LINE_HEIGHT + 2;
}

function paragraphWithHangingIndentAndInlineValue(cursor: PdfCursor, value: string, inlineValue: string) {
  const labelMatch = value.match(/^(\d+\.\s+)(.*)$/);
  if (!labelMatch) {
    paragraph(cursor, value);
    if (inlineValue) {
      cursor.doc.setFont(PDF_FONT, 'bold');
      cursor.doc.text(inlineValue, PAGE.marginX, cursor.y);
      cursor.doc.setFont(PDF_FONT, 'normal');
      cursor.y += LINE_HEIGHT;
    }
    return;
  }
  
  const serialNumber = labelMatch[1];
  const labelText = labelMatch[2];
  const serialWidth = cursor.doc.getTextWidth(serialNumber);
  const labelStartX = PAGE.marginX + serialWidth;
  
  // Calculate text before the value
  const textBeforeValue = labelText + ' ';
  const availableWidth = cursor.contentWidth - serialWidth;
  
  // Split the text before value to handle wrapping
  const textBeforeLines = split(cursor, textBeforeValue, availableWidth);
  
  // Calculate total height needed
  const totalLines = textBeforeLines.length;
  ensure(cursor, totalLines * LINE_HEIGHT + 2);
  
  cursor.doc.text(serialNumber, PAGE.marginX, cursor.y);
  
  // Render text before value (normal font)
  cursor.doc.text(textBeforeLines, labelStartX, cursor.y);
  
  // Render the inline value in bold on the same line as the last line of text before value
  if (inlineValue) {
    const lastLineY = cursor.y + (textBeforeLines.length - 1) * LINE_HEIGHT;
    const lastLineWidth = cursor.doc.getTextWidth(textBeforeLines[textBeforeLines.length - 1]);
    const valueX = labelStartX + lastLineWidth + 2;
    
    cursor.doc.setFont(PDF_FONT, 'bold');
    cursor.doc.text(inlineValue, valueX, lastLineY);
    cursor.doc.setFont(PDF_FONT, 'normal');
  }
  
  cursor.y += totalLines * LINE_HEIGHT + 2;
}

function renderJustifiedParagraph(cursor: PdfCursor, text: string, boldValues: string[], firstLineIndent = 12) {
  if (!text || text.trim() === '') return;

  const indentWidth = firstLineIndent;
  const availableWidth = cursor.contentWidth - indentWidth;

  // Split text into segments and identify which should be bold
  const segments: { text: string; bold: boolean }[] = [];
  let remaining = text;

  boldValues.forEach(boldValue => {
    if (!boldValue) return;
    const parts = remaining.split(boldValue);
    if (parts.length > 1) {
      segments.push({ text: parts[0], bold: false });
      segments.push({ text: boldValue, bold: true });
      remaining = parts.slice(1).join(boldValue);
    }
  });

  if (remaining) {
    segments.push({ text: remaining, bold: false });
  }

  // Tokenize segments into words (non-whitespace sequences of fragments)
  type WordFragment = { text: string; bold: boolean };
  const words: WordFragment[][] = [];
  let currentWordFragments: WordFragment[] = [];

  segments.forEach(seg => {
    const parts = seg.text.split(/(\s+)/);
    parts.forEach(part => {
      if (!part) return;
      if (/^\s+$/.test(part)) {
        if (currentWordFragments.length > 0) {
          words.push(currentWordFragments);
          currentWordFragments = [];
        }
      } else {
        currentWordFragments.push({ text: part, bold: seg.bold });
      }
    });
  });
  if (currentWordFragments.length > 0) {
    words.push(currentWordFragments);
  }

  if (words.length === 0) return;

  // Measure word width with proper font weights
  const getWordWidth = (fragments: WordFragment[]): number => {
    let w = 0;
    fragments.forEach(f => {
      cursor.doc.setFont(PDF_FONT, f.bold ? 'bold' : 'normal');
      w += cursor.doc.getTextWidth(f.text);
    });
    return w;
  };

  cursor.doc.setFont(PDF_FONT, 'normal');
  const normalSpaceWidth = cursor.doc.getTextWidth(' ');

  // Wrap words into lines based on available widths
  type LineItem = { words: WordFragment[][]; isFirstLine: boolean };
  const lines: LineItem[] = [];
  let currentLine: WordFragment[][] = [];
  let currentLineWidth = 0;
  let isFirstLine = true;

  words.forEach(wordFragments => {
    const wordWidth = getWordWidth(wordFragments);
    const targetMaxWidth = isFirstLine ? availableWidth : cursor.contentWidth;
    const spaceNeeded = currentLine.length === 0 ? 0 : normalSpaceWidth;

    if (currentLineWidth + spaceNeeded + wordWidth > targetMaxWidth && currentLine.length > 0) {
      lines.push({ words: currentLine, isFirstLine });
      currentLine = [wordFragments];
      currentLineWidth = wordWidth;
      isFirstLine = false;
    } else {
      currentLine.push(wordFragments);
      currentLineWidth += spaceNeeded + wordWidth;
    }
  });

  if (currentLine.length > 0) {
    lines.push({ words: currentLine, isFirstLine });
  }

  // Render lines with first-line indent and justified alignment
  ensure(cursor, lines.length * LINE_HEIGHT);

  lines.forEach((lineObj, lineIndex) => {
    const isFirst = lineObj.isFirstLine;
    const isLast = lineIndex === lines.length - 1;
    const startX = isFirst ? PAGE.marginX + indentWidth : PAGE.marginX;
    const targetLineWidth = isFirst ? availableWidth : cursor.contentWidth;

    const lineWords = lineObj.words;
    let totalWordWidth = 0;
    lineWords.forEach(w => {
      totalWordWidth += getWordWidth(w);
    });

    let spaceWidth = normalSpaceWidth;
    if (!isLast && lineWords.length > 1) {
      const extraSpace = targetLineWidth - totalWordWidth;
      spaceWidth = extraSpace > 0 ? extraSpace / (lineWords.length - 1) : normalSpaceWidth;
    }

    let currentX = startX;
    lineWords.forEach((wordFragments, wIdx) => {
      if (wIdx > 0) currentX += spaceWidth;

      wordFragments.forEach(fragment => {
        cursor.doc.setFont(PDF_FONT, fragment.bold ? 'bold' : 'normal');
        cursor.doc.text(fragment.text, currentX, cursor.y);
        currentX += cursor.doc.getTextWidth(fragment.text);
      });
    });

    cursor.y += LINE_HEIGHT;
  });

  cursor.doc.setFont(PDF_FONT, 'normal');
}

function text(cursor: PdfCursor, value: string) {
  ensure(cursor, LINE_HEIGHT);
  cursor.doc.text(value, PAGE.marginX, cursor.y);
  cursor.y += LINE_HEIGHT;
}

function drawBlank(doc: JsPdfInstance, x: number, y: number, width: number) {
  doc.line(x, y + 1.4, Math.min(PAGE.width - PAGE.marginX, x + width), y + 1.4);
}

function ensure(cursor: PdfCursor, neededHeight: number, noPageBreak = false) {
  if (cursor.y + neededHeight <= PAGE.bottom) return;
  if (noPageBreak) return;
  cursor.doc.addPage();
  cursor.y = PAGE.top;
  if (_docketContinuationTracking) {
    _docketContinuationPages.push(cursor.doc.getNumberOfPages());
    cursor.y = DOCKET_CONTENT_START_Y;
  }
}

function split(cursor: PdfCursor, value: string, width: number) {
  return cursor.doc.splitTextToSize(value || '', width) as string[];
}

function normalizePesticideValues(values: PesticidePdfValues): PesticidePdfValues {
  let normalized = { ...initialPesticidePdfValues, ...values };
  if (!normalized.sampleDrawnDay || !normalized.sampleDrawnMonth || !normalized.sampleDrawnYear) {
    const date = new Date(`${normalized.sampleDrawnDate}T00:00:00`);
    if (!Number.isNaN(date.getTime())) {
      normalized.sampleDrawnDay = normalized.sampleDrawnDay || String(date.getDate()).padStart(2, '0');
      normalized.sampleDrawnMonth = normalized.sampleDrawnMonth || date.toLocaleString('en-IN', { month: 'long' });
      normalized.sampleDrawnYear = normalized.sampleDrawnYear || String(date.getFullYear()).slice(-2);
    }
  }
  // Normalize active ingredients for backward compatibility
  normalized = normalizeActiveIngredients(normalized);
  // Ensure new fields have default values for backward compatibility
  // (already handled by spreading initialPesticidePdfValues which includes defaults)
  return normalized;
}

export function pesticideNameWithoutTrade(values: Pick<PesticidePdfValues, 'activeIngredient' | 'formulationType' | 'insecticideCommonName' | 'technicalName'> & Partial<PesticidePdfValues>) {
  const effectiveValues = values.activeIngredients && values.activeIngredients.length > 0
    ? normalizeActiveIngredients(values as PesticidePdfValues)
    : values;
  // Check if this is a combination product based on active ingredient field
  const activeIngredientIsCombo = isCombinationProductFromActiveIngredient(effectiveValues.activeIngredient);
  const technicalNameIsCombo = isCombinationProduct(effectiveValues.technicalName);
  const staleCombinationIngredient = activeIngredientIsCombo && !technicalNameIsCombo;
  const isCombo = activeIngredientIsCombo && technicalNameIsCombo;

  if (isCombo) {
    // For combination products, build the display from the active ingredient field
    // which contains the name+concentration pairs (e.g., "Fipronil 18.5% Acephate 22%")
    // Normalize the entire active ingredient string before parsing to handle spaces around % and units
    const normalizedActiveIngredient = normalizeActiveIngredientString(effectiveValues.activeIngredient);
    const parsed = parseCombinationActiveIngredient(normalizedActiveIngredient);
    const formulationType = values.formulationType === 'Others'
      ? values.manualFormulationType?.trim() || ''
      : values.formulationType?.trim() || '';

    // Build the combination display: "Fipronil 18.5% + Acephate 22% GR"
    const parts = parsed.map(item => {
      // Remove any % signs from the name (should not be there)
      const name = item.name?.replace(/%/g, '').trim() || '';
      let conc = item.concentration?.trim() || '';
      // Don't remove formulation codes from concentration - keep them as part of the concentration
      // Only fix % formatting
      let finalConc = conc;

      // Remove % that appears after w/w or at the end incorrectly
      finalConc = finalConc.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
      finalConc = finalConc.replace(/%$/g, '');

      // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
      finalConc = finalConc.replace(/%\s*%/g, '%');
      finalConc = finalConc.trim();

      // Add % after numeric value if not present (no space between number and %)
      const numericMatch = finalConc.match(/^(\d+(?:\.\d+)?)/);
      if (numericMatch) {
        const numeric = numericMatch[1];
        // Check if % is already present after the number
        if (!finalConc.match(new RegExp(`^${numeric}%`))) {
          // Insert % right after the number without space
          finalConc = finalConc.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
        }
      }

      // Ensure unit appears after % if present
      // Match pattern like "18 w/v" or "18% w/v" or "18% SG" and normalize to "18% w/v" or "18% SG"
      const unitMatch = finalConc.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
      if (unitMatch) {
        const [, numeric, , unit] = unitMatch;
        finalConc = `${numeric}% ${unit}`;
      }

      const part = name && finalConc ? `${name} ${finalConc}` : (name || finalConc);
      return part;
    }).filter(part => part && part.trim() !== '');

    const combinationDisplay = parts.join(' + ');
    const formulationDisplay = formulationType ? ` ${formulationType}` : '';

    // For combination products, check if formulation type is already present in the display
    // to avoid duplicates like "WP WP"
    if (formulationType) {
      const formulationUpper = formulationType.toUpperCase();
      const hasFormulation = combinationDisplay.toUpperCase().includes(formulationUpper);
      if (hasFormulation) {
        return combinationDisplay;
      }
    }
    return `${combinationDisplay}${formulationDisplay}`.trim();
  }

  // For single ingredient products, use the original behavior but ensure % is present
  const technical = sanitizeTechnicalName(effectiveValues.technicalName) || effectiveValues.insecticideCommonName;
  let active = staleCombinationIngredient ? '' : effectiveValues.activeIngredient || '';
  const formulation = staleCombinationIngredient ? '' : effectiveValues.formulationType === 'Others' ? effectiveValues.manualFormulationType : effectiveValues.formulationType;
  const formulationDisplay = formulation ? ` ${formulation}` : '';

  // Don't remove formulation codes from active ingredient - keep them as part of the concentration

  // Fix single active ingredient formatting
  // Ensure % appears immediately after numeric value, before w/w
  if (active) {
    // Remove % that appears after w/w or at the end incorrectly
    active = active.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
    active = active.replace(/%$/g, '');

    // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
    active = active.replace(/%\s*%/g, '%');

    // Add % after numeric value if not present (no space between number and %)
    const numericMatch = active.match(/^(\d+(?:\.\d+)?)/);
    if (numericMatch) {
      const numeric = numericMatch[1];
      // Check if % is already present after the number
      if (!active.match(new RegExp(`^${numeric}%`))) {
        // Insert % right after the number without space
        active = active.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
      }
    }

    // Ensure unit appears after % if present
    // Match pattern like "18 w/v" or "18% w/v" or "18% SG" and normalize to "18% w/v" or "18% SG"
    const unitMatch = active.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
    if (unitMatch) {
      const [, numeric, , unit] = unitMatch;
      active = `${numeric}% ${unit}`;
    }
  }

  const activeDisplay = active ? ` ${active}` : '';

  // Use intelligent deduplication for single products
  // Ensure active ingredient is properly formatted before passing to deduplication
  const formattedActive = active.replace(/%\s*%/g, '%').trim();
  const deduplicated = buildPesticideProductDescription(technical, formattedActive, formulation || '');
  if (deduplicated) return deduplicated;

  return `${technical}${activeDisplay}${formulationDisplay}`.trim();
}

/**
 * Builds a pesticide product description including trade name with intelligent duplicate removal.
 * Combines trade name, active ingredient, and formulation type while removing duplicates.
 *
 * @param values - Pesticide form values including tradeName, activeIngredient, and formulationType
 * @returns A clean, deduplicated product description
 */
export function pesticideNameWithTrade(values: Pick<PesticidePdfValues, 'tradeName' | 'activeIngredient' | 'formulationType' | 'manualFormulationType'> & Partial<PesticidePdfValues>) {
  const tradeName = values.tradeName?.trim() || '';
  let activeIngredient = values.activeIngredient?.trim() || '';
  const formulationType = values.formulationType === 'Others'
    ? values.manualFormulationType?.trim() || ''
    : values.formulationType?.trim() || '';

  // Don't remove formulation codes from active ingredient - keep them as part of the concentration

  // Apply % and unit formatting to active ingredient
  if (activeIngredient) {
    // Remove % that appears after w/w or at the end incorrectly
    activeIngredient = activeIngredient.replace(/(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB)%/gi, '$1');
    activeIngredient = activeIngredient.replace(/%$/g, '');

    // Remove duplicate % signs that might appear (e.g., "50% %" → "50%")
    activeIngredient = activeIngredient.replace(/%\s*%/g, '%');

    // Add % after numeric value if not present (no space between number and %)
    const numericMatch = activeIngredient.match(/^(\d+(?:\.\d+)?)/);
    if (numericMatch) {
      const numeric = numericMatch[1];
      // Check if % is already present after the number
      if (!activeIngredient.match(new RegExp(`^${numeric}%`))) {
        // Insert % right after the number without space
        activeIngredient = activeIngredient.replace(new RegExp(`^${numeric}\s*`), `${numeric}%`);
      }
    }

    // Ensure unit appears after % if present
    // Match pattern like "18 w/v" or "18% w/v" or "18% SG" and normalize to "18% w/v" or "18% SG"
    const unitMatch = activeIngredient.match(/^(\d+(?:\.\d+)?)\s*(%?)\s*(w\/w|w\/v|v\/v|v\/m|v\/w|s\/p|g\/g|e\/c|PPM|PPB|EC|SC|SL|WG|WP|WDG|GR|CS|OD|DS|EW|ME|EO|DP|GP|RB|TP|WS|SP|FS|KC|DF|FT|MC|ZC|AS|AE|ES|SS|LS|SG)$/i);
    if (unitMatch) {
      const [, numeric, , unit] = unitMatch;
      activeIngredient = `${numeric}% ${unit}`;
    }
  }

  // Use intelligent deduplication
  // Ensure active ingredient is properly formatted before passing to deduplication
  const formattedActiveIngredient = activeIngredient.replace(/%\s*%/g, '%').trim();
  const deduplicated = buildPesticideProductDescription(tradeName, formattedActiveIngredient, formulationType);
  return deduplicated || [tradeName, formattedActiveIngredient, formulationType].filter(Boolean).join(' ').trim();
}

function isAssistantDirectorOfAgricultureDesignation(values: PesticidePdfValues): boolean {
  return values.designation === 'Asst. Director of Agriculture' || values.designation === 'Assistant Director of Agriculture' || values.designation === 'Asst. Director of Agriculture (T)';
}

function isAssistantDirectorOfAgricultureTDesignation(values: PesticidePdfValues): boolean {
  return values.designation === 'Asst. Director of Agriculture (T)';
}

// Mandal of the sampled premises - for ADA this is the Place of Collection (Mandal) value
function sampleMandal(values: PesticidePdfValues): string {
  if (isAssistantDirectorOfAgricultureDesignation(values)) {
    const place = values.sampleDrawingMandal || values.placeOfCollectionMandal || '';
    return place === 'Others' ? values.manualPlaceOfCollection || '' : place;
  }
  return values.mandal === 'Others' ? values.manualMandal : values.mandal || values.manualMandal || '';
}

// Officer-side location - for ADA this is the manual DIVISION value; for ADA (T) it is the OFFICE value
function officerLocation(values: PesticidePdfValues): string {
  if (isAssistantDirectorOfAgricultureTDesignation(values)) {
    return values.office || '';
  }
  if (isAssistantDirectorOfAgricultureDesignation(values)) {
    return values.manualDivision || values.division || '';
  }
  return values.mandal === 'Others' ? values.manualMandal : values.mandal;
}

function inspectorAddress(values: PesticidePdfValues) {
  const resolvedQualification = values.qualification === 'Others' ? values.manualQualification : values.qualification;
  const officerNameWithQualification = values.officerName && resolvedQualification 
    ? `${values.officerName}, ${resolvedQualification}`
    : values.officerName;
  const isADA = isAssistantDirectorOfAgricultureDesignation(values);
  const isADAT = isAssistantDirectorOfAgricultureTDesignation(values);
  const resolvedMandal = officerLocation(values);
  const resolvedDistrict = values.district === 'Others' ? values.manualDistrict : values.district;
  
  // Format district with PIN Code (e.g., "Kumurambheem Asifabad -504297")
  const districtWithPincode = values.pincode && resolvedDistrict 
    ? `${resolvedDistrict} -${values.pincode}`
    : resolvedDistrict || '';
  
  // Format email in brackets (e.g., "(email@example.com)")
  const emailInBrackets = values.officerEmail && values.officerEmail.trim() 
    ? `(${values.officerEmail.trim()})` 
    : '';
  
  const addressParts = [
    officerNameWithQualification,
    statutoryDesignationDisplay(values.designation),
    resolvedMandal ? (isADAT ? resolvedMandal : `${resolvedMandal} ${isADA ? 'Division' : 'Mandal'}`) : '',
    districtWithPincode,
  ]
    .map((part) => part.trim())
    .filter(Boolean);
  
  // Add email separately to avoid it being filtered out
  let address = addressParts.join('\n');
  if (emailInBrackets) {
    address += '\n' + emailInBrackets;
  }
  
  return formatAddressWithCommas(address);
}

function formatAddressWithCommas(address: string): string {
  if (!address || !address.trim()) return address;
  const lines = address.split('\n').filter(line => line.trim());
  const formatted = lines.map((line, index) => {
    const trimmedLine = line.trim();
    // Don't add punctuation to lines that are already in brackets (like email addresses)
    if (trimmedLine.startsWith('(') && trimmedLine.endsWith(')')) {
      return trimmedLine;
    }
    if (index === lines.length - 1) {
      return trimmedLine + '.';
    }
    return trimmedLine + ',';
  });
  return formatted.join('\n');
}

function inspectorLine(values: PesticidePdfValues) {
  const resolvedQualification = values.qualification === 'Others' ? values.manualQualification : values.qualification;
  const officerNameWithQualification = values.officerName && resolvedQualification 
    ? `${values.officerName}, ${resolvedQualification}`
    : values.officerName;
  const isADA = isAssistantDirectorOfAgricultureDesignation(values) && !isAssistantDirectorOfAgricultureTDesignation(values);
  const location = officerLocation(values);
  const resolvedDistrict = values.district === 'Others' ? values.manualDistrict : values.district;
  const locationWithLabel = isADA && location ? `${location} Division` : location;
  return [officerNameWithQualification, statutoryDesignationDisplay(values.designation), locationWithLabel, resolvedDistrict].map((part) => part.trim()).filter(Boolean).join('\n');
}

function designationLine(values: PesticidePdfValues) {
  const location = officerLocation(values);
  const parts = [statutoryDesignationDisplay(values.designation)];
  if (location) {
    parts.push(location);
  }
  return parts.map((part) => part.trim()).filter(Boolean).join(', ');
}

function stripAddressParts(address: string, parts: Array<string | undefined | null>) {
  const needles = parts.map((part) => String(part || '').trim().toLowerCase()).filter(Boolean);
  if (!needles.length) return address;
  return String(address || '')
    .split(/[\n,]+/)
    .map((segment) => segment.trim())
    .filter((segment) => segment && !needles.some((needle) => segment.toLowerCase().includes(needle)))
    .join(', ');
}

function buildDealerAddress(values: PesticidePdfValues) {
  const resolvedMandal = sampleMandal(values);
  const resolvedDistrict = values.district === 'Others' ? values.manualDistrict : values.district;
  const cleanedDealerAddress = stripAddressParts(values.dealerAddress, [resolvedMandal, resolvedDistrict]);
  const mandalWithText = resolvedMandal ? `${resolvedMandal} Mandal` : '';
  const districtWithPincode = values.pincode && resolvedDistrict ? `${resolvedDistrict} - ${values.pincode}` : resolvedDistrict;
  // Skip premises location when it matches the mandal to avoid printing the mandal twice
  const premisesLocation = values.premisesLocation && values.premisesLocation.trim() !== (resolvedMandal || '').trim()
    ? values.premisesLocation
    : '';
  const addressLines = [values.dealerName, cleanedDealerAddress, premisesLocation, mandalWithText, districtWithPincode].map((part) => part.trim()).filter(Boolean);
  
  // Add punctuation: commas to all lines except last, full stop to last line
  const formattedLines = addressLines.map((line, index) => {
    if (index === addressLines.length - 1) {
      // Last line: add full stop if not already ending with . or ,
      return line.endsWith('.') || line.endsWith(',') ? line : `${line}.`;
    } else {
      // Other lines: add comma if not already ending with , or .
      return line.endsWith(',') || line.endsWith('.') ? line : `${line},`;
    }
  });
  
  return formattedLines.join('\n');
}

function dealerLocation(values: PesticidePdfValues) {
  const resolvedMandal = sampleMandal(values);
  const resolvedDistrict = values.district === 'Others' ? values.manualDistrict : values.district;
  const addressWithoutNewlines = stripAddressParts(values.dealerAddress.replace(/\n/g, ', '), [resolvedMandal, resolvedDistrict]);
  // Skip premises location when it matches the mandal to avoid printing the mandal twice
  const premisesLocation = values.premisesLocation && values.premisesLocation.trim() !== (resolvedMandal || '').trim()
    ? values.premisesLocation
    : '';
  const cleanedParts = [addressWithoutNewlines, premisesLocation]
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => part.replace(/^,+|,+$/g, '').trim()); // Remove leading/trailing commas
  const joined = cleanedParts.join(', ');
  // Remove multiple consecutive commas and ensure single space after comma
  return joined.replace(/,+/g, ',').replace(/,\s*,/g, ',').replace(/,\s+/g, ', ');
}

function splitDrawnDate(values: PesticidePdfValues) {
  return {
    day: values.sampleDrawnDay || '__',
    month: values.sampleDrawnMonth || '________',
    year: values.sampleDrawnYear || '__',
  };
}

function getSampleFilePart(values: PesticidePdfValues) {
  return sanitizeFilePart(values.cdaCode || values.batchNumber || values.insecticideCommonName || values.dealerName) || 'PesticideSample';
}

function getPesticideFormFilePart(formType: PesticideStatutoryFormType) {
  if (formType === 'VC') return 'FormVC';
  if (formType === 'VD') return 'FormVD';
  if (formType === 'VE') return 'FormVE';
  return 'DocketSheet';
}

function formatDate(value: string) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function sanitizeFilePart(value: string) {
  return value.trim().replace(/[^a-z0-9_-]+/gi, '_').slice(0, 40);
}

/**
 * Post-process continuation pages of a Docket Sheet: draw the watermark and
 * "DOCKET SHEET" title header on every overflow page so the document looks
 * consistent across all pages. Also adds page numbering ("Page 1/2", "Page 2/2")
 * on all docket pages strictly ONLY if the Docket Sheet extends to more than one page
 * (if 1 page, never display "1/1").
 * Called AFTER drawDocket has finished so that no existing layout, spacing,
 * or page-break logic is modified.
 */
async function drawDocketContinuationHeaders(doc: JsPdfInstance) {
  // If no continuation pages were created, Docket Sheet is strictly a single page.
  // Never display page numbers (no "1/1") and do not modify the 1-page layout.
  if (_docketContinuationPages.length === 0) return;

  const docketEndPage = doc.getNumberOfPages();
  const totalDocketPages = docketEndPage - _docketStartPage + 1;
  if (totalDocketPages <= 1) {
    _docketContinuationPages = [];
    return;
  }

  const lastPage = doc.getNumberOfPages();
  const uniquePages = Array.from(new Set(_docketContinuationPages));

  // 1. Watermark and title header on every continuation page
  for (const pageNum of uniquePages) {
    doc.setPage(pageNum);
    await drawWatermark(doc);
    // Draw the same title as page 1: bold, centered, underlined "DOCKET SHEET" at exact DOCKET_TITLE_Y
    doc.setFont(PDF_FONT, 'bold');
    doc.setFontSize(TITLE_SIZE);
    const title = 'DOCKET SHEET';
    doc.text(title, PAGE.width / 2, DOCKET_TITLE_Y, { align: 'center' });
    const titleWidth = doc.getTextWidth(title);
    doc.line(PAGE.width / 2 - titleWidth / 2, DOCKET_TITLE_Y + 1.5, PAGE.width / 2 + titleWidth / 2, DOCKET_TITLE_Y + 1.5);
    // Reset font back to body defaults
    doc.setFont(PDF_FONT, 'normal');
    doc.setFontSize(BODY_SIZE);
  }

  // 2. Page numbers (e.g. "Page 1/2", "Page 2/2") strictly ONLY when more than one page (never for 1 page / no "1/1")
  for (let pageNum = _docketStartPage; pageNum <= docketEndPage; pageNum++) {
    doc.setPage(pageNum);
    const docketPageIndex = pageNum - _docketStartPage + 1;
    const pageText = `Page ${docketPageIndex}/${totalDocketPages}`;
    doc.setFont(PDF_FONT, 'normal');
    doc.setFontSize(10);
    doc.text(pageText, PAGE.width / 2, 286, { align: 'center' });
    doc.setFontSize(BODY_SIZE);
  }

  // Return to the last page so any subsequent drawing (if any) continues there
  doc.setPage(lastPage);
  _docketContinuationPages = [];
}

async function drawWatermark(doc: JsPdfInstance) {
  try {
    const response = await fetch('/images/telangana-govt_emblem.webp');
    const blob = await response.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const dataUrl = reader.result as string;
        
        // Large watermark size to show complete emblem (increased by 50% total)
        const watermarkWidth = 156;
        const watermarkHeight = 104; // Maintain aspect ratio (3:2)
        
        // Center the watermark on the page with proper margins
        const watermarkX = (210 - watermarkWidth) / 2;
        const watermarkY = (297 - watermarkHeight) / 2;
        
        // Try to set opacity using GState if available
        try {
          const gState = (doc as any).GState({ opacity: 0.14 });
          doc.setGState(gState);
        } catch {
          // GState not supported, continue without opacity
        }
        
        // Draw watermark
        doc.addImage(dataUrl, 'WEBP', watermarkX, watermarkY, watermarkWidth, watermarkHeight);
        
        // Reset opacity if GState was used
        try {
          doc.setGState((doc as any).GState({ opacity: 1.0 }));
        } catch {
          // GState not supported, ignore
        }
        
        resolve(null);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (error) {
    console.error('Error loading watermark image:', error);
  }
}


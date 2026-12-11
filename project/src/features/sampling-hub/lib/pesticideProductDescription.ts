/**
 * Intelligent duplicate removal for pesticide product descriptions.
 *
 * Combines Trade Name, Active Ingredient, and Formulation while removing
 * duplicate words, phrases, percentages, and formulation codes.
 *
 * Preserves original capitalization and spacing while normalizing for comparison.
 */

/**
 * Standard formulation codes treated as complete tokens for deduplication.
 */
const FORMULATION_CODES = new Set([
  'EC', 'SC', 'SL', 'WG', 'WP', 'WDG', 'GR', 'CS', 'OD', 'DS', 'EW',
  'ME', 'EO', 'DP', 'GP', 'RB', 'TP', 'WS', 'SP', 'FS', 'KC', 'DF',
  'FT', 'MC', 'ZC', 'AS', 'AE', 'ES', 'SS', 'LS', 'SG', 'WG', 'WP',
]);

/**
 * Tokenizes a string into words and phrases, preserving formulation codes as single tokens.
 * Splits on spaces but keeps known formulation codes together.
 */
function tokenize(value: string): string[] {
  if (!value) return [];
  const trimmed = value.trim();
  if (!trimmed) return [];

  const tokens: string[] = [];
  let current = '';
  let i = 0;

  while (i < trimmed.length) {
    const remaining = trimmed.slice(i).toUpperCase();
    let matchedCode: string | null = null;

    // Check for formulation codes (2-3 letter codes)
    for (const code of FORMULATION_CODES) {
      if (remaining.startsWith(code)) {
        // Check if it's a complete word (followed by space, end, or non-letter)
        const nextChar = trimmed[i + code.length];
        if (!nextChar || /\s/.test(nextChar) || /[0-9%]/.test(nextChar)) {
          matchedCode = code;
          break;
        }
      }
    }

    if (matchedCode) {
      if (current) {
        tokens.push(current.trim());
        current = '';
      }
      tokens.push(trimmed.slice(i, i + matchedCode.length));
      i += matchedCode.length;
      // Skip any spaces after the code
      while (i < trimmed.length && /\s/.test(trimmed[i])) {
        i++;
      }
    } else if (/\s/.test(trimmed[i])) {
      if (current) {
        tokens.push(current.trim());
        current = '';
      }
      i++;
    } else {
      current += trimmed[i];
      i++;
    }
  }

  if (current) {
    tokens.push(current.trim());
  }

  return tokens.filter(Boolean);
}

/**
 * Normalizes a token for case-insensitive comparison.
 */
function normalizeToken(token: string): string {
  return token.toUpperCase().replace(/\s+/g, ' ');
}

/**
 * Builds a clean pesticide product description by combining trade name,
 * active ingredient, and formulation with intelligent duplicate removal.
 *
 * The algorithm processes fields in order (Trade Name → Active Ingredient → Formulation)
 * and only adds tokens/phrases that don't already exist in previously processed fields.
 *
 * @param tradeName - The trade name of the pesticide
 * @param activeIngredient - The active ingredient (may include concentration)
 * @param formulationType - The formulation type (e.g., EC, SC, WG)
 * @returns A clean, deduplicated product description
 *
 * @example
 * buildPesticideProductDescription('Pretichlor 50% EC', '50% EC', 'EC')
 * // Returns: 'Pretichlor 50% EC'
 *
 * @example
 * buildPesticideProductDescription('Pretichlor', 'Chlorpyrifos 50%', 'EC')
 * // Returns: 'Pretichlor Chlorpyrifos 50% EC'
 */
export function buildPesticideProductDescription(
  tradeName: string,
  activeIngredient: string,
  formulationType: string
): string {
  const parts = [tradeName, activeIngredient, formulationType]
    .map((p) => p?.trim() || '')
    .filter(Boolean);

  if (parts.length === 0) return '';

  // Tokenize each part
  const tokenizedParts = parts.map(tokenize);

  // Track seen tokens and phrases (from previously processed parts only)
  const seenTokens = new Set<string>();
  const seenPhrases = new Set<string>();

  // Helper to check if a phrase starting at position i is a duplicate
  const isDuplicatePhrase = (tokens: string[], startIndex: number): number => {
    // Check longest phrases first
    for (let len = Math.min(tokens.length - startIndex, 5); len >= 2; len--) {
      const phrase = tokens.slice(startIndex, startIndex + len).join(' ');
      if (seenPhrases.has(normalizeToken(phrase))) {
        return len;
      }
    }
    return 0;
  };

  const resultTokens: string[] = [];

  for (const partTokens of tokenizedParts) {
    let i = 0;
    while (i < partTokens.length) {
      // First check for phrase duplicates (longer phrases first)
      const phraseLen = isDuplicatePhrase(partTokens, i);

      if (phraseLen > 0) {
        // Skip the duplicate phrase
        i += phraseLen;
      } else {
        const token = partTokens[i];
        const normalized = normalizeToken(token);

        // Check if individual token is a duplicate
        if (!seenTokens.has(normalized)) {
          resultTokens.push(token);
          seenTokens.add(normalized);

          // Also add this token as a phrase of length 1
          seenPhrases.add(normalized);
        }
        i++;
      }
    }

    // After processing a part, add all phrase combinations to seenPhrases
    // to catch cross-part duplicates in subsequent parts
    for (let len = 2; len <= resultTokens.length; len++) {
      for (let start = 0; start <= resultTokens.length - len; start++) {
        const phrase = resultTokens.slice(start, start + len).join(' ');
        seenPhrases.add(normalizeToken(phrase));
      }
    }
  }

  // Join with single spaces
  return resultTokens.join(' ').trim();
}

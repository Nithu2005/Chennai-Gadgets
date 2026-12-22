/**
 * Payment-gateway content compliance guardrails for product listings.
 * Keep this list editable so restricted words or unverified famous brand names
 * are flagged in both the Admin UI and server-side product validation.
 */
export const FORBIDDEN_GATEWAY_WORDS: readonly string[] = [
  'replica',
  'first copy',
  'master copy',
  'mirror quality',
  'inspired by',
  'clone',
  'duplicate',
  'aaa',
  '7a',
  'fake',
  'imitation',
  'copy',
  'casio',
  'apple',
  'airpods',
  'samsung',
  'fossil',
  'rolex',
  'omega',
  'tissot',
  'g-shock',
  'gshock',
];

export const FORBIDDEN_WORD_ERROR =
  'This word may cause payment gateway rejection. Please remove it.';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function findForbiddenGatewayWords(text: string): string[] {
  const input = (text || '').trim();
  if (!input) return [];

  const matched: string[] = [];
  for (const word of FORBIDDEN_GATEWAY_WORDS) {
    const pattern = new RegExp(`\\b${escapeRegex(word)}\\b`, 'i');
    if (pattern.test(input)) {
      matched.push(word);
    }
  }
  return matched;
}

export function checkProductCompliance(fields: {
  name?: string;
  brand?: string;
  description?: string;
  specifications?: Record<string, string>;
}): { ok: true } | { ok: false; matchedWords: string[]; error: string } {
  const specText = fields.specifications
    ? Object.entries(fields.specifications)
        .map(([k, v]) => `${k} ${v}`)
        .join(' ')
    : '';

  const combined = [
    fields.name ?? '',
    fields.brand ?? '',
    fields.description ?? '',
    specText,
  ].join(' ');

  const matchedWords = findForbiddenGatewayWords(combined);
  if (matchedWords.length > 0) {
    return {
      ok: false,
      matchedWords,
      error: `${FORBIDDEN_WORD_ERROR} Restricted term found: "${matchedWords.join('", "')}".`,
    };
  }

  return { ok: true };
}

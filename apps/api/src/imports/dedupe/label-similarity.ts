/**
 * How alike two bank labels are, for the probable duplicates of `dedupe.ts`
 * and the reconciliation of typed rows. Pure: no I/O, no logging (labels are
 * private data).
 */

/**
 * Words that say how the money moved, not with whom; they appear in most
 * labels of a kind and would make every card payment look alike.
 */
const LABEL_STOPWORDS = new Set([
  'PAIEMENT',
  'PSC',
  'CARTE',
  'ACHAT',
  'PRLV',
  'PRELEVEMENT',
  'SEPA',
  'VIR',
  'VIREMENT',
  'INST',
  'INSTANTANE',
  'PERMANENT',
  'RETRAIT',
  'DAB',
  'CHQ',
  'CHEQUE',
  'REMISE',
  'REF',
  'REFERENCE',
  'MOTIF',
  'ECH',
  'ECHEANCE',
  'FACTURE',
  'EUR',
  'EUROS',
  'DES',
  'LES',
  'AUX',
  'POUR',
  'SAS',
  'SARL',
  'EURL',
  'WWW',
  'COM',
  'MME',
  'MLLE',
  'MONSIEUR',
  'MADAME',
])

/**
 * Tokens of a label that identify a counterparty: words of 3+ letters that
 * are not stopwords, and long numbers (cheque numbers, mandate references).
 * Short numbers and mixed tokens (dates, card digits, formatting-specific
 * refs) differ between sources and are ignored.
 */
export function significantTokens(rawLabel: string): Set<string> {
  const tokens = foldAccents(rawLabel)
    .toUpperCase()
    .split(/[^A-Z0-9]+/)
    .filter(
      (t) =>
        (/^[A-Z]{3,}$/.test(t) && !LABEL_STOPWORDS.has(t)) ||
        /^\d{5,}$/.test(t),
    )
  return new Set(tokens)
}

/**
 * Overlap coefficient |A ∩ B| / min(|A|, |B|), in [0, 1]; 0 when either side
 * has no significant token. Using the smaller side lets a short history label
 * (`CAFE DE LA GARE`) match a longer CSV one that also names the city.
 */
export function tokenOverlap(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0
  let shared = 0
  for (const t of a) if (b.has(t)) shared++
  return shared / Math.min(a.size, b.size)
}

export function foldAccents(text: string): string {
  return text
    .replace(/Œ/g, 'OE')
    .replace(/œ/g, 'oe')
    .replace(/Æ/g, 'AE')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
}

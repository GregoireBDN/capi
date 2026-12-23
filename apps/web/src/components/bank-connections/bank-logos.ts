/**
 * The banks whose logo Capi serves itself (`public/banks/<slug>.png`): no
 * request to a third party, and the CSP `img-src 'self'` holds. Where each
 * comes from: `public/banks/SOURCES.md`. Any other bank keeps its initial.
 */
const LOGOS: Record<string, readonly string[]> = {
  bnp: ['bnp paribas'],
  bourso: ['boursobank', 'boursorama'],
  cic: ['cic'],
  'credit-mutuel': ['credit mutuel'],
  'la-banque-postale': ['la banque postale', 'banque postale'],
  lcl: ['lcl'],
  'societe-generale': ['societe generale', 'sg'],
}

const words = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/** The bank's logo, found on whole words: « CIC Est » is CIC. */
export function bankLogoUrl(bankName: string): string | null {
  const name = `${words(bankName)} `
  const found = Object.entries(LOGOS).find(([, names]) =>
    names.some((known) => name.startsWith(`${known} `)),
  )
  return found ? `/banks/${found[0]}.png` : null
}

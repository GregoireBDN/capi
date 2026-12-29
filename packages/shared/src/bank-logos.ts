/**
 * The banks whose logo Capi carries itself, by the file's name (the web's
 * `public/banks/<slug>.png`, the phone app's `assets/banks/`): never a
 * request to a third party. Where each comes from: `SOURCES.md` beside
 * them. Any other bank keeps its initial.
 */
const LOGOS: Record<BankLogo, readonly string[]> = {
  'banque-populaire': ['banque populaire'],
  bnp: ['bnp paribas'],
  bourso: ['boursobank', 'boursorama'],
  'caisse-epargne': ['caisse d epargne', 'caisse epargne'],
  cic: ['cic'],
  'credit-agricole': ['credit agricole'],
  'credit-mutuel': ['credit mutuel'],
  'hello-bank': ['hello bank'],
  'la-banque-postale': ['la banque postale', 'banque postale'],
  lcl: ['lcl'],
  n26: ['n26'],
  revolut: ['revolut'],
  'societe-generale': ['societe generale', 'sg'],
  'trade-republic': ['trade republic'],
  wise: ['wise', 'transferwise'],
}

/** Logos drawn on their own full background: they fill a round disc. */
const FILLING: readonly BankLogo[] = ['bnp', 'lcl']

export const logoFillsDisc = (logo: BankLogo) => FILLING.includes(logo)

const words = (name: string) =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

export type BankLogo =
  | 'banque-populaire'
  | 'bnp'
  | 'bourso'
  | 'caisse-epargne'
  | 'cic'
  | 'credit-agricole'
  | 'credit-mutuel'
  | 'hello-bank'
  | 'la-banque-postale'
  | 'lcl'
  | 'n26'
  | 'revolut'
  | 'societe-generale'
  | 'trade-republic'
  | 'wise'

/** The bank's logo, found on whole words: « CIC Est » is CIC. */
export function bankLogo(bankName: string): BankLogo | null {
  const name = `${words(bankName)} `
  const found = (Object.keys(LOGOS) as BankLogo[]).find((logo) =>
    LOGOS[logo].some((known) => name.startsWith(`${known} `)),
  )
  return found ?? null
}

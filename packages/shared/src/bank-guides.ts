/*
 * The export guides (#1593, #1594): for a bank, the few screens that lead to
 * the file Capi reads, each one drawn from a handful of pieces with one of
 * them ringed. Static: nothing here is fetched, no bank site is called or
 * framed. A drawing is never a copy: the bank's colour and its menu words,
 * no logo, and the screens say « Dessin ».
 *
 * A new bank is one entry of `BANK_GUIDES` (its ticket under #1593); the
 * spec beside this file says what every entry must hold.
 */

/** Where the bank lets one export: its website, its app, or both. */
export type GuidePlace = 'site' | 'app' | 'both'

/** How wide a grey line is, for what the drawing leaves out. */
export type GuideLineWidth = 'short' | 'medium' | 'long'

/** One piece of a drawn screen, top to bottom. */
export type GuidePiece =
  /** A grey line: something on the bank's page the guide does not need. */
  | { kind: 'line'; width: GuideLineWidth }
  /** A row of a list (an account), named or left grey. */
  | { kind: 'row'; label?: string }
  /** A button, `filled` when it is the page's main one. */
  | { kind: 'button'; label: string; filled?: boolean }
  /** Two date fields, « from » and « to ». */
  | { kind: 'dates' }
  /** An open menu: its entries, one under the other. */
  | { kind: 'menu'; items: readonly string[] }
  /** A choice of formats, side by side. */
  | { kind: 'chips'; items: readonly string[] }

/**
 * The one place to press: a word of the bank's menu bar, or a piece of the
 * screen (`item` for one entry of a menu or of the formats).
 */
export type GuideRing =
  | { at: 'nav'; index: number }
  | { at: 'body'; index: number; item?: number }

export interface GuideStep {
  /** The few words, before the quoted name. */
  say: string
  /** The bank's own name for what is pressed, shown quoted. */
  quote?: string
  /** The words of the bank's menu bar on this screen. */
  nav: readonly string[]
  body: readonly GuidePiece[]
  ring: GuideRing
}

export interface BankGuide {
  id: string
  name: string
  /** Shown on the bank's disc: there is no logo in a guide. */
  initials: string
  /** The bank's colour (`#rrggbb`), for the bar of its drawings. */
  color: string
  /** Its second colour, for the main button and the chosen format. */
  accent: string
  /** Where its menu words sit: in the coloured bar, or as tabs under it. */
  menu: 'bar' | 'tabs'
  place: GuidePlace
  /** Other names an account's bank may carry, in plain lower case. */
  aliases: readonly string[]
  steps: readonly GuideStep[]
  /** Where the path was read, and the day (`YYYY-MM-DD`). */
  source: { url: string; site: string; readOn: string }
  /**
   * The day someone holding an account there followed the path to the file
   * (`YYYY-MM-DD`); null until then, and the guide says « À confirmer ». A
   * help page is not enough: the bank's own left a step out (the owner on
   * BoursoBank, 2026-12-28).
   */
  checkedOn: string | null
}

export const BANK_GUIDES: readonly BankGuide[] = [
  {
    id: 'boursobank',
    name: 'BoursoBank',
    initials: 'B',
    color: '#0d1b3e',
    accent: '#e6007e',
    menu: 'bar',
    place: 'site',
    aliases: ['boursobank', 'boursorama', 'bourso'],
    steps: [
      {
        say: 'Ouvre ton',
        quote: 'compte',
        nav: ['Comptes', 'Bourse'],
        body: [
          { kind: 'row' },
          { kind: 'row', label: 'Compte bancaire' },
          { kind: 'row' },
        ],
        ring: { at: 'body', index: 1 },
      },
      {
        say: 'Sur la page du compte,',
        quote: 'Exporter des opérations',
        nav: ['Comptes', 'Bourse'],
        body: [
          { kind: 'row', label: 'Compte bancaire' },
          { kind: 'button', label: 'Exporter des opérations' },
          { kind: 'line', width: 'long' },
          { kind: 'line', width: 'medium' },
        ],
        ring: { at: 'body', index: 1 },
      },
      {
        say: 'Choisis les dates, puis',
        quote: 'Rechercher',
        nav: ['Comptes', 'Bourse'],
        body: [
          { kind: 'dates' },
          { kind: 'button', label: 'Rechercher', filled: true },
          { kind: 'line', width: 'long' },
          { kind: 'line', width: 'medium' },
        ],
        ring: { at: 'body', index: 1 },
      },
      {
        say: 'Sous la liste,',
        quote: 'Exporter en Format CSV',
        nav: ['Comptes', 'Bourse'],
        body: [
          { kind: 'line', width: 'long' },
          { kind: 'line', width: 'medium' },
          { kind: 'line', width: 'long' },
          { kind: 'button', label: 'Exporter en Format CSV' },
        ],
        ring: { at: 'body', index: 3 },
      },
    ],
    source: {
      url: 'https://www.boursobank.com/aide-en-ligne/banque/releves-et-documents-bancaires/question/comment-et-sous-quels-formats-puis-je-exporter-mes-mouvements-de-compte-et-de-carte-bancaire-26780',
      site: 'boursobank.com',
      readOn: '2026-12-28',
    },
    checkedOn: null,
  },
  {
    id: 'cic',
    name: 'CIC',
    initials: 'C',
    color: '#0a3b8f',
    accent: '#00a886',
    menu: 'tabs',
    place: 'site',
    aliases: ['cic'],
    steps: [
      {
        say: 'Dans le menu,',
        quote: 'Situation',
        nav: ['Situation', 'Opérations', 'Services'],
        body: [
          { kind: 'row' },
          { kind: 'row' },
          { kind: 'line', width: 'medium' },
        ],
        ring: { at: 'nav', index: 0 },
      },
      {
        say: 'Puis',
        quote: 'Téléchargement',
        nav: ['Situation', 'Opérations', 'Services'],
        body: [
          { kind: 'menu', items: ['Comptes', 'Téléchargement', 'Cartes'] },
          { kind: 'line', width: 'long' },
        ],
        ring: { at: 'body', index: 0, item: 1 },
      },
      {
        say: 'Format CSV, tes dates, puis',
        quote: 'Télécharger',
        nav: ['Situation', 'Opérations', 'Services'],
        body: [
          { kind: 'chips', items: ['CSV', 'OFX'] },
          { kind: 'dates' },
          { kind: 'button', label: 'Télécharger', filled: true },
        ],
        ring: { at: 'body', index: 2 },
      },
    ],
    source: {
      url: 'https://pilotkine.fr/aide/exporter-son-releve-csv-par-banque',
      site: 'pilotkine.fr',
      readOn: '2026-12-28',
    },
    checkedOn: null,
  },
]

/** The list « Ta banque ? » gets a search from this many banks. */
export const GUIDE_SEARCH_FROM = 8

const PLACE_WORDS: Record<GuidePlace, string> = {
  site: 'Sur le site',
  app: 'Dans l’appli',
  both: 'Site ou appli',
}

/** Said at once, under the bank's name: where its export is. */
export function guidePlaceWords(place: GuidePlace): string {
  return PLACE_WORDS[place]
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

/**
 * The guide of an account's bank, found on whole words (« CIC Est » is
 * CIC), null when the bank has none yet or the account names no bank.
 */
export function bankGuideFor(
  bankName: string | null | undefined,
): BankGuide | null {
  const name = plain(bankName ?? '')
  if (!name) return null
  const padded = ` ${name} `
  return (
    BANK_GUIDES.find((guide) =>
      guide.aliases.some((alias) => padded.includes(` ${alias} `)),
    ) ?? null
  )
}

/** The banks whose name or other names hold what was typed. */
export function searchBankGuides(typed: string): readonly BankGuide[] {
  const query = plain(typed)
  if (!query) return BANK_GUIDES
  return BANK_GUIDES.filter((guide) =>
    [guide.name, ...guide.aliases].some((name) => plain(name).includes(query)),
  )
}

/** How many screens a guide has: the bank's, then Capi's own. */
export function guideLength(guide: BankGuide): number {
  return guide.steps.length + 1
}

/** Whether a piece, or one of its entries, is the screen's ringed place. */
export function isRinged(ring: GuideRing, index: number, item?: number) {
  return (
    ring.at === 'body' &&
    ring.index === index &&
    (ring.item === undefined || ring.item === item)
  )
}

function luminance(color: string): number {
  const channel = (at: number) => {
    const value = Number.parseInt(color.slice(at, at + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

/** White or near-black, whichever reads better on the bank's colour. */
export function guideInk(color: string): '#ffffff' | '#1d1d1b' {
  const light = luminance(color)
  // Contrast with white against contrast with the dark ink.
  return 1.05 / (light + 0.05) >= (light + 0.05) / 0.062 ? '#ffffff' : '#1d1d1b'
}

/** Whether nobody holding an account there has followed the path yet. */
export function guideToConfirm(guide: BankGuide): boolean {
  return guide.checkedOn === null
}

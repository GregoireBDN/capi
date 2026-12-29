/*
 * The export guides (#1593, #1594): for a bank, the few screens that lead to
 * the file Capi reads, each one drawn from a handful of pieces with one of
 * them ringed. Static: nothing here is fetched, no bank site is called or
 * framed. A drawing is never a copy: the bank's colour and its menu words,
 * no logo (the bank's sits beside its name, from `bank-logos.ts`).
 *
 * A new bank is one entry of `BANK_GUIDES` (its ticket under #1593); the
 * spec beside this file says what every entry must hold.
 */

/** Where a path is followed: on the bank's website, or in its app. */
export type GuidePlace = 'site' | 'app'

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
  /** One choice in a column: round marks, or square ones to tick. */
  | {
      kind: 'choices'
      as: 'radio' | 'check'
      items: readonly string[]
      /** The one marked. */
      chosen: number
    }
  /** An app's bar along the bottom of the screen. */
  | { kind: 'tabs'; items: readonly string[] }
  /** A round search button (a magnifier), at the end of its line. */
  | { kind: 'search' }

/**
 * The one place to press: a word of the bank's menu bar, or a piece of the
 * screen (`item` for one entry of a menu, of the formats or of a choice).
 */
export type GuideRing =
  | { at: 'nav'; index: number }
  | { at: 'body'; index: number; item?: number }

export interface GuideStep {
  /** The few words, before the quoted name. */
  say: string
  /** The bank's own name for what is pressed, shown quoted. */
  quote?: string
  /** The words of the bank's menu bar on this screen; none in an app. */
  nav: readonly string[]
  /** The menu word whose part of the site is open, underlined. */
  open?: number
  /** The page's own title: a band across a site, the top bar of an app. */
  title?: string
  body: readonly GuidePiece[]
  ring: GuideRing
}

/**
 * Where a path comes from: a public page and the day it was read, or the
 * day someone holding an account there told it (no page to link then).
 */
export type GuideSource =
  | { url: string; site: string; readOn: string }
  | { toldOn: string }

/** One way to the file: the steps on the site, or the steps in the app. */
export interface GuidePath {
  place: GuidePlace
  /** What the file is: a CSV, unless the bank gives only its PDF there. */
  file?: 'pdf'
  steps: readonly GuideStep[]
  source: GuideSource
  /**
   * The day someone holding an account there followed the path to the file
   * (`YYYY-MM-DD`); null until then. Kept here for whoever maintains the
   * guides, never shown: « À confirmer », then « Pas encore testé », told
   * the owner nothing on the screen (2026-12-28). A
   * help page is not enough: the bank's own left a step out (the owner on
   * BoursoBank, 2026-12-28).
   */
  checkedOn: string | null
}

export interface BankGuide {
  id: string
  name: string
  /** Shown on the bank's disc while Capi carries no logo of it. */
  initials: string
  /** The bank's colour (`#rrggbb`), for the bar of its drawings. */
  color: string
  /** Its second colour, for the main button and the chosen format. */
  accent: string
  /** Behind a page's title (`title` of a step); its colour by default. */
  band?: string
  /** Its app's top bar, when it is not in the bank's colour. */
  appColor?: string
  /** Its site's top bar: in the bank's colour, or white (« light »). */
  menu: 'bar' | 'light'
  /** Other names an account's bank may carry, in plain lower case. */
  aliases: readonly string[]
  /**
   * The bank's own site, where one signs in: a plain link beside the steps
   * of the site's path (the owner, 2026-12-28), never fetched or framed.
   */
  site: { url: string; name: string }
  /**
   * The bank's app on the App Store, when it has one: on an iPhone,
   * « Ouvrir l'appli » beside the steps of the app's path opens that page,
   * whose own button opens the app. No bank publishes a link that opens its
   * app directly, and a guessed one would do nothing on a tap.
   */
  appStore?: string
  /**
   * One path per place the bank exports from, the site's first: the steps
   * differ between a bank's site and its app, so the place is chosen first,
   * before any step (the owner, 2026-12-28), for every bank, also one with a
   * single path (2026-12-29): the other place then leads to it.
   */
  paths: readonly GuidePath[]
}

/** The first words of CIC's menu, as the owner's captures show them. */
const CIC_NAV = ['Raccourcis', 'Situation', 'Opérations', 'Services'] as const

export const BANK_GUIDES: readonly BankGuide[] = [
  {
    id: 'boursobank',
    name: 'BoursoBank',
    initials: 'B',
    color: '#0d1b3e',
    accent: '#c2266e',
    menu: 'bar',
    aliases: ['boursobank', 'boursorama', 'bourso'],
    site: { url: 'https://clients.boursobank.com/', name: 'boursobank.com' },
    appStore: 'https://apps.apple.com/fr/app/id425368900',
    paths: [
      {
        place: 'site',
        steps: [
          {
            say: 'Ouvre ton',
            quote: 'compte',
            nav: ['Mes comptes', 'Services', 'Produits'],
            body: [
              { kind: 'row' },
              { kind: 'row', label: 'Compte bancaire' },
              { kind: 'row' },
            ],
            ring: { at: 'body', index: 1 },
          },
          {
            say: 'Sur la page du compte, sous les dates,',
            quote: 'Exporter les opérations',
            nav: ['Mes comptes', 'Services', 'Produits'],
            body: [
              { kind: 'dates' },
              {
                kind: 'button',
                label: 'Exporter les opérations',
                filled: true,
              },
              { kind: 'line', width: 'long' },
              { kind: 'line', width: 'medium' },
            ],
            ring: { at: 'body', index: 1 },
          },
          {
            say: 'Tes dates, le format CSV, puis',
            quote: 'Exporter',
            nav: ['Mes comptes', 'Services', 'Produits'],
            body: [
              { kind: 'dates' },
              { kind: 'chips', items: ['CSV', 'Excel', 'QIF', 'OFX'] },
              { kind: 'button', label: 'Exporter', filled: true },
            ],
            ring: { at: 'body', index: 2 },
          },
        ],
        // The bank's help page (« Rechercher », then « Exporter en Format
        // CSV ») no longer matches the site: the steps follow the owner's
        // own captures of it, 2026-12-28 (never kept in the repository).
        source: {
          url: 'https://www.boursobank.com/aide-en-ligne/banque/releves-et-documents-bancaires/question/comment-et-sous-quels-formats-puis-je-exporter-mes-mouvements-de-compte-et-de-carte-bancaire-26780',
          site: 'boursobank.com',
          readOn: '2026-12-28',
        },
        checkedOn: null,
      },
      {
        place: 'app',
        steps: [
          {
            say: 'Ouvre ton',
            quote: 'compte',
            nav: [],
            body: [
              { kind: 'line', width: 'medium' },
              { kind: 'row', label: 'Compte bancaire' },
              { kind: 'row' },
            ],
            ring: { at: 'body', index: 1 },
          },
          {
            say: 'Touche la loupe',
            nav: [],
            body: [{ kind: 'search' }, { kind: 'row' }, { kind: 'row' }],
            ring: { at: 'body', index: 0 },
          },
          {
            say: 'Sous la recherche,',
            quote: 'Exporter les opérations',
            nav: [],
            body: [
              { kind: 'line', width: 'long' },
              {
                kind: 'button',
                label: 'Exporter les opérations',
                filled: true,
              },
              { kind: 'row' },
            ],
            ring: { at: 'body', index: 1 },
          },
          {
            say: 'Ta période, le format CSV, puis',
            quote: 'Exporter',
            nav: [],
            body: [
              { kind: 'row', label: 'Période' },
              { kind: 'chips', items: ['CSV', 'Excel', 'OFX'] },
              { kind: 'button', label: 'Exporter', filled: true },
            ],
            ring: { at: 'body', index: 2 },
          },
        ],
        // Told by the owner, then redrawn from his own captures of the
        // search and export screens (never kept in the repository). Where
        // the magnifier sits is not on them: the path waits for his check.
        source: { toldOn: '2026-12-28' },
        checkedOn: null,
      },
    ],
  },
  {
    id: 'cic',
    name: 'CIC',
    initials: 'C',
    color: '#25368b',
    accent: '#007c82',
    band: '#005257',
    appColor: '#39818a',
    menu: 'light',
    aliases: ['cic'],
    site: { url: 'https://www.cic.fr/', name: 'cic.fr' },
    appStore: 'https://apps.apple.com/fr/app/id1436157872',
    paths: [
      {
        place: 'site',
        steps: [
          {
            say: 'Dans le menu,',
            quote: 'Situation',
            nav: CIC_NAV,
            body: [
              { kind: 'row', label: 'Compte courant' },
              { kind: 'row', label: 'Livret A' },
              { kind: 'line', width: 'medium' },
            ],
            ring: { at: 'nav', index: 1 },
          },
          {
            say: 'Puis',
            quote: 'Téléchargement',
            nav: CIC_NAV,
            open: 1,
            body: [
              {
                kind: 'menu',
                items: [
                  'Comptes et contrats',
                  'Avis d’opérés',
                  'Téléchargement',
                  'Portefeuilles Titres',
                ],
              },
            ],
            ring: { at: 'body', index: 0, item: 2 },
          },
          {
            say: 'Choisis le format',
            quote: 'CSV',
            nav: CIC_NAV,
            open: 1,
            title: 'Téléchargement d’opérations',
            body: [
              {
                kind: 'choices',
                as: 'radio',
                items: ['OFX', 'QIF', 'Excel', 'CSV'],
                chosen: 3,
              },
            ],
            ring: { at: 'body', index: 0, item: 3 },
          },
          {
            say: 'Plus bas, coche un seul compte, puis',
            quote: 'Télécharger',
            nav: CIC_NAV,
            open: 1,
            title: 'Téléchargement d’opérations',
            body: [
              {
                kind: 'choices',
                as: 'check',
                items: ['Compte courant', 'Livret A'],
                chosen: 0,
              },
              { kind: 'button', label: 'Télécharger', filled: true },
            ],
            ring: { at: 'body', index: 1 },
          },
        ],
        // The menu, the formats and « one account only » follow the owner's
        // own captures of the site, 2026-12-29 (never kept in the
        // repository); the last button is not on them, it comes from this page.
        source: {
          url: 'https://pilotkine.fr/aide/exporter-son-releve-csv-par-banque',
          site: 'pilotkine.fr',
          readOn: '2026-12-28',
        },
        checkedOn: null,
      },
      {
        place: 'app',
        file: 'pdf',
        steps: [
          {
            say: 'En bas à droite,',
            quote: 'Plus',
            nav: [],
            title: 'Accueil',
            body: [
              { kind: 'row', label: 'Compte courant' },
              { kind: 'line', width: 'long' },
              {
                kind: 'tabs',
                items: ['Accueil', 'Comptes', 'Virements', 'Plus'],
              },
            ],
            ring: { at: 'body', index: 2, item: 3 },
          },
          {
            say: 'Puis',
            quote: 'RIB/IBAN et documents',
            nav: [],
            title: 'Plus de fonctionnalités',
            body: [
              {
                kind: 'menu',
                items: [
                  'Moyens de paiement',
                  'RIB/IBAN et documents',
                  'Bourse',
                ],
              },
            ],
            ring: { at: 'body', index: 0, item: 1 },
          },
          {
            say: 'Ensuite',
            quote: 'Extraits de comptes et documents',
            nav: [],
            title: 'RIB/IBAN et documents',
            body: [
              {
                kind: 'menu',
                items: [
                  'RIB/IBAN',
                  'Extraits de comptes et documents',
                  'Attestations assurances',
                ],
              },
            ],
            ring: { at: 'body', index: 0, item: 1 },
          },
          {
            say: 'Onglet Extraits, ouvre le mois voulu :',
            quote: 'Extrait de comptes',
            nav: [],
            title: 'Documents',
            body: [
              { kind: 'chips', items: ['Extraits', 'Contrats'] },
              { kind: 'row', label: 'Extrait de comptes' },
              { kind: 'row', label: 'Extrait de comptes' },
            ],
            ring: { at: 'body', index: 1 },
          },
          {
            say: 'Partage le PDF pour l’enregistrer sur ton téléphone',
            nav: [],
            title: 'Extrait de comptes',
            body: [
              { kind: 'line', width: 'long' },
              { kind: 'line', width: 'medium' },
              { kind: 'button', label: 'Partager', filled: true },
            ],
            ring: { at: 'body', index: 2 },
          },
        ],
        // The app gives no CSV, only the monthly statement, which Capi reads
        // (#790). Drawn after the owner's captures (never kept in the
        // repository); the opened PDF and its share key are not on them.
        source: { toldOn: '2026-12-29' },
        checkedOn: null,
      },
    ],
  },
]

/** The list « Ta banque ? » gets a search from this many banks. */
export const GUIDE_SEARCH_FROM = 8

const PLACE_WORDS: Record<GuidePlace, string> = {
  site: 'Sur le site',
  app: 'Dans l’appli',
}

/** The places a bank exports from, in the order of its paths. */
export function guidePlaces(guide: BankGuide): readonly GuidePlace[] {
  return guide.paths.map((path) => path.place)
}

/** Asked for every bank, in this order. */
export const GUIDE_PLACES: readonly GuidePlace[] = ['site', 'app']

/**
 * Said under a place the guide has no steps for: the one it goes through
 * instead. Never that the bank has no export there: nobody checked.
 */
export function guideDetour(
  guide: BankGuide,
  place: GuidePlace,
): string | undefined {
  const { place: through } = guidePath(guide, place)
  if (through === place) return undefined
  return through === 'site' ? 'Passe par le site' : 'Passe par l’appli'
}

/** Said at once, under the bank's name: where its export is. */
export function guidePlaceWords(guide: BankGuide): string {
  const places = guidePlaces(guide)
  return places.length > 1 ? 'Site ou appli' : PLACE_WORDS[places[0] ?? 'site']
}

/**
 * The bank's path for a place; its first one when it has none there (a
 * bank that exports from its site alone, asked from a phone).
 */
export function guidePath(guide: BankGuide, place: GuidePlace): GuidePath {
  // The spec holds every bank to one path at least.
  return guide.paths.find((one) => one.place === place) ?? guide.paths[0]
}

/** A place in words: the row to choose it, and the pill over its steps. */
export function guidePlaceWord(place: GuidePlace): string {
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

/** How many screens a path has: the bank's, then Capi's own. */
export function guideLength(path: GuidePath): number {
  return path.steps.length + 1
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
export function guideToConfirm(path: GuidePath): boolean {
  return path.checkedOn === null
}

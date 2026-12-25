import { moduleOfPath } from '@capi/shared/modules'
import type { ModuleId } from '@capi/shared/modules'
import type { Tone } from './theme'

/**
 * The pages of Capi by their address, the web app's own: a notification or a
 * shared link opens the same page in both. A page gets its route in
 * `src/app/(onglets)/` when it is built; until then `ToCome` shows it.
 */
export const PAGES = {
  '/budget': 'Budget',
  '/transactions': 'Opérations',
  '/subscriptions': 'Abonnements',
  '/month-review': 'Bilans',
  '/year-review': 'Bilan de l’année',
  '/accounts': 'Patrimoine',
  '/net-worth': 'Patrimoine net',
  '/crypto': 'Crypto',
  '/reserves': 'Réserves',
  '/envelopes': 'Enveloppe',
  '/salary': 'Salaire',
  '/owed': 'Dépenses partagées',
  '/import': 'Relevés',
  '/documents': 'Documents',
  '/assistants': 'Assistants',
  '/forecast': 'Prévision',
  '/money-flow': 'Répartition',
  '/todo': 'À faire',
  '/to-confirm': 'À confirmer',
  '/settings': 'Réglages',
  '/categories': 'Catégories',
  '/rules': 'Règles',
} as const

export type PagePath = keyof typeof PAGES
export type IsOn = (id: ModuleId) => boolean

const PATHS = Object.keys(PAGES) as PagePath[]

/** The page an address belongs to: `/owed/12` is « Dépenses partagées ». */
export const pageOf = (path: string): PagePath | undefined =>
  PATHS.find((page) => path === page || path.startsWith(`${page}/`))

/** The module that switched the page at this address off, if any. */
export function moduleOff(path: string, isOn: IsOn): ModuleId | undefined {
  const id = moduleOfPath(path)
  return id && !isOn(id) ? id : undefined
}

export interface MenuTile {
  path: PagePath
  label: string
  tone: Tone
}

/** The Menu's tiles, in the order of the web app's navigation. */
const TILES: readonly { path: PagePath; tone: Tone; instead?: PagePath }[] = [
  { path: '/subscriptions', tone: 'chart2' },
  // Without the month close, « Bilans » opens the year.
  { path: '/month-review', tone: 'chart7', instead: '/year-review' },
  // No page of the app leads to it otherwise (the home's « Fin de mois »
  // card is gone).
  { path: '/forecast', tone: 'chart1' },
  { path: '/accounts', tone: 'chart1' },
  { path: '/reserves', tone: 'chart3' },
  { path: '/salary', tone: 'chart3' },
  { path: '/owed', tone: 'chart5' },
  { path: '/import', tone: 'muted' },
  { path: '/documents', tone: 'muted' },
  { path: '/assistants', tone: 'chart4' },
]

/** The tiles left once the switched-off modules' pages are gone. */
export function menuTiles(isOn: IsOn): MenuTile[] {
  return TILES.flatMap(({ path, tone, instead }) => {
    const to = [path, instead].find((at) => at && !moduleOff(at, isOn))
    return to ? [{ path: to, label: PAGES[path], tone }] : []
  })
}

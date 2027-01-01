import { FLAG_NAMES } from './flags.gen'

/**
 * A country's flag in place of an envelope's icon, for a trip: stored in the
 * envelope's `icon` as `flag-<code>`, drawn by each app from its own copy.
 */
export type FlagCode = keyof typeof FLAG_NAMES
export type FlagIconKey = `flag-${FlagCode}`

const PREFIX = 'flag-'
const ALL = Object.keys(FLAG_NAMES) as FlagCode[]

/** Shown first: where people living in France travel the most. */
const FREQUENT: readonly FlagCode[] = [
  ...(['es', 'it', 'pt', 'gr', 'gb', 'ma', 'de', 'be', 'nl', 'ch'] as const),
  ...(['ie', 'hr', 'tn', 'tr', 'us', 'ca', 'jp', 'th', 'is', 'fr'] as const),
]

/** The flag an icon's name stands for, null for any other icon. */
export function flagOf(icon: string | null | undefined): FlagCode | null {
  if (!icon?.startsWith(PREFIX)) return null
  const code = icon.slice(PREFIX.length)
  return Object.hasOwn(FLAG_NAMES, code) ? (code as FlagCode) : null
}

export const flagIcon = (code: FlagCode): FlagIconKey => `${PREFIX}${code}`

/** The icon under the colours to choose: a flag would cover them. */
export const colorIcon = <TIcon extends string>(icon: TIcon) =>
  flagOf(icon) ? 'plane' : icon

/** Without accents, hyphens nor typographic apostrophes: « cote d'ivoire ». */
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim()

export interface FlagSection {
  title: string
  codes: readonly FlagCode[]
}

/**
 * The flags to choose from: the usual ones first, then every country; with a
 * search, only the countries whose name holds it, those starting with it
 * first.
 */
export function flagSections(query: string): readonly FlagSection[] {
  const needle = plain(query)
  if (!needle && query.trim() === '')
    return [
      { title: 'Souvent choisis', codes: FREQUENT },
      { title: 'Tous les pays', codes: ALL },
    ]
  const found = needle
    ? ALL.filter((code) => plain(FLAG_NAMES[code]).includes(needle))
    : []
  const starts = (code: FlagCode) => plain(FLAG_NAMES[code]).startsWith(needle)
  return [
    {
      title: 'Pays',
      codes: [...found.filter(starts), ...found.filter((c) => !starts(c))],
    },
  ]
}

/** The two lists of an envelope's « Icône » page. */
export type IconTab = 'icons' | 'flags'
export const ICON_TABS: readonly { value: IconTab; label: string }[] = [
  { value: 'icons', label: 'Icônes' },
  { value: 'flags', label: 'Drapeaux' },
]
export const FLAG_SEARCH = {
  label: 'Chercher un pays',
  empty: 'Aucun pays',
} as const

export { FLAG_NAMES }

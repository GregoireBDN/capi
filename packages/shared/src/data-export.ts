/**
 * What the archive of « Mes données » holds (#548), in the tiles' order,
 * each with its name and its colour (a token both apps have): a white tile
 * carries its icon, its name and its figure (the owner's « Le petit
 * dossier », 2026-12-30, #1784, then « Côte à côte, avec les noms »,
 * 2026-12-31).
 */
export const EXPORT_KINDS = [
  { key: 'transactions', one: 'opération', many: 'opérations', tone: 'chart3' },
  { key: 'accounts', one: 'compte', many: 'comptes', tone: 'primary' },
  { key: 'budgets', one: 'budget', many: 'budgets', tone: 'chart7' },
  { key: 'envelopes', one: 'enveloppe', many: 'enveloppes', tone: 'chart2' },
  { key: 'receivables', one: 'partagée', many: 'partagées', tone: 'chart5' },
  { key: 'investments', one: 'placement', many: 'placements', tone: 'chart6' },
] as const

export type ExportKind = (typeof EXPORT_KINDS)[number]['key']
export type ExportTone = (typeof EXPORT_KINDS)[number]['tone']

const COUNT = new Intl.NumberFormat('fr-FR')

/** A tile's figure, « – » until it is known. */
export const exportCount = (value: number | undefined): string =>
  value === undefined ? '–' : COUNT.format(value)

/** A tile's name beside its icon: « Opérations », « Compte » for one. */
export function exportName(
  kind: (typeof EXPORT_KINDS)[number],
  value: number | undefined,
): string {
  const word = value === 1 ? kind.one : kind.many
  return word.charAt(0).toUpperCase() + word.slice(1)
}

/** A tile read aloud: « 1 248 opérations ». */
export function exportCountLabel(
  kind: (typeof EXPORT_KINDS)[number],
  value: number | undefined,
): string {
  return `${exportCount(value)} ${value === 1 ? kind.one : kind.many}`
}

const MONTHS = [
  'janvier',
  'février',
  'mars',
  'avril',
  'mai',
  'juin',
  'juillet',
  'août',
  'septembre',
  'octobre',
  'novembre',
  'décembre',
]

/**
 * « Depuis mars 2024 » from the first operation's day (`2024-03-14`), read
 * as a calendar date, never through a time zone; null with no operation.
 */
export function exportSince(since: string | null | undefined): string | null {
  const [, year, month] = since?.match(/^(\d{4})-(\d{2})-\d{2}$/) ?? []
  const name = MONTHS[Number(month) - 1]
  return year && name ? `Depuis ${name} ${year}` : null
}

/** `capi-2026-11-29.zip` from `attachment; filename="capi-2026-11-29.zip"`. */
export function fileNameOf(disposition: string | null): string {
  return disposition?.match(/filename="([^"]+)"/)?.[1] ?? 'capi.zip'
}

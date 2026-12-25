/** What the archive of « Mes données » holds (#548), in the tiles' order. */
export const EXPORT_KINDS = [
  { key: 'accounts', one: 'compte', many: 'comptes' },
  { key: 'transactions', one: 'opération', many: 'opérations' },
  { key: 'budgets', one: 'budget', many: 'budgets' },
  { key: 'envelopes', one: 'enveloppe', many: 'enveloppes' },
  { key: 'receivables', one: 'partagée', many: 'partagées' },
  { key: 'investments', one: 'placement', many: 'placements' },
] as const

export type ExportKind = (typeof EXPORT_KINDS)[number]['key']

const COUNT = new Intl.NumberFormat('fr-FR')

/** A tile's figure, « – » until it is known. */
export const exportCount = (value: number | undefined): string =>
  value === undefined ? '–' : COUNT.format(value)

/** `capi-2026-11-29.zip` from `attachment; filename="capi-2026-11-29.zip"`. */
export function fileNameOf(disposition: string | null): string {
  return disposition?.match(/filename="([^"]+)"/)?.[1] ?? 'capi.zip'
}

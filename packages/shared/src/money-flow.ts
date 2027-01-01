/**
 * « Où va l’argent » (#998) in words, for the web page and the phone app: how each place of the flow is named, a part's name, its
 * share, and what the month took back beside its income. What flows where
 * is the API's (`MoneyFlowDto`); the drawing's geometry is in
 * `money-flow-layout`.
 */

import { formatWholeEuros } from './money'

/**
 * The page's name, and the key's that opens it (« Répartition » until the
 * owner, 2027-01-01: « qu'est-ce que c'est répartition ? »).
 */
export const FLOW_TITLE = 'Où va l’argent'

export const SOURCE_NAMES = {
  income: 'Revenus',
  reserves: 'Réserves',
  balance: 'Sur le compte',
} as const

export type FlowSourceKey = keyof typeof SOURCE_NAMES

/** Money taken back keeps its own colour all along its ribbon. */
export const STRONG_SOURCES: ReadonlySet<string> = new Set<FlowSourceKey>([
  'reserves',
  'balance',
])

export const BLOCK_NAMES = {
  fixed: 'Charges fixes',
  subscriptions: 'Abonnements',
  saved: 'Mis de côté',
  everyday: 'Au quotidien',
  left: 'Reste',
} as const

export type FlowBlockKey = keyof typeof BLOCK_NAMES

export const isBlockKey = (key: string): key is FlowBlockKey =>
  key in BLOCK_NAMES

const PART_NAMES: Partial<Record<string, string>> = {
  savings: 'Épargne',
  investments: 'Placements',
  left: 'Reste',
  uncategorized: 'Sans catégorie',
}

/** A part's own name, else its key's, else « Sans catégorie ». */
export const partName = (part: { key: string; name: string | null }): string =>
  part.name ?? PART_NAMES[part.key] ?? 'Sans catégorie'

/** « 32 % » of `total`; nothing of an empty total. */
export const flowShare = (cents: number, total: number) =>
  total > 0 ? `${Math.round((cents / total) * 100)} %` : undefined

/** What the month took beside its first source: « + 200 € pris en réserve ». */
export const takenNote = (
  others: readonly { key: FlowSourceKey; amountCents: number }[],
) =>
  others
    .map(
      (source) =>
        `+ ${formatWholeEuros(source.amountCents)} ${source.key === 'reserves' ? 'pris en réserve' : 'pris sur le compte'}`,
    )
    .join(' · ')

/** A block's parts, the biggest first, and the biggest's amount. */
export function sortedParts<T extends { amountCents: number }>(
  parts: readonly T[],
) {
  const sorted = [...parts].sort((a, b) => b.amountCents - a.amountCents)
  return { parts: sorted, biggest: sorted[0]?.amountCents ?? 0 }
}

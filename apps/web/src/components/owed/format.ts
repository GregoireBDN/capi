import { formatCents } from '@capi/shared/money'

/**
 * The net position with someone owed both ways (#484), after a colon
 * (« Net : … », « Il restera : … »): « Camille vous doit 15 € », « vous
 * devez 15 € à Camille », « quittes ».
 */
export function netText(name: string, netCents: number): string {
  if (netCents === 0) return 'quittes'
  return netCents > 0
    ? `${name} vous doit ${formatCents(netCents)}`
    : `vous devez ${formatCents(-netCents)} à ${name}`
}

/** Search of the « Dépenses partagées » pages: `?side=owe` shows « Je dois ». */
export interface OwedSearch {
  side?: 'owe'
}

export function validateOwedSearch(
  search: Record<string, unknown>,
): OwedSearch {
  return search.side === 'owe' ? { side: 'owe' } : {}
}

/** « 31 déc. »: the context says the year. */
export function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

/** « décembre » for `2026-12`. */
export function monthWord(month: string): string {
  const [year, number] = month.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    month: 'long',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, number - 1, 1)))
}

/** « Avant décembre » for a month's first day, else « Avant le 8 déc. ». */
export function beforeTitle(from: string): string {
  return from.endsWith('-01')
    ? `Avant ${monthWord(from.slice(0, 7))}`
    : `Avant le ${shortDay(from)}`
}

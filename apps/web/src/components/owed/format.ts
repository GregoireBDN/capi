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

/** A person's page: `?month=YYYY-MM` opens its fuel month (#1713). */
export function validateContactSearch(
  search: Record<string, unknown>,
): OwedSearch & { month?: string } {
  const { month } = search
  return {
    ...validateOwedSearch(search),
    ...(typeof month === 'string' &&
      /^20\d{2}-(?:0[1-9]|1[0-2])$/.test(month) && { month }),
  }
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

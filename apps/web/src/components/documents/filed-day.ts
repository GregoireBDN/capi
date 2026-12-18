import type { DocumentDto } from '#/api/types.gen'

/** A month's short name on a document's tile. */
export const SHORT_MONTHS = [
  'janv',
  'févr',
  'mars',
  'avr',
  'mai',
  'juin',
  'juil',
  'août',
  'sept',
  'oct',
  'nov',
  'déc',
] as const

/** A receipt's filing day in Paris: « 20 » and its month's index. */
export function filedDay(doc: DocumentDto): { day: string; month: number } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris',
    day: 'numeric',
    month: 'numeric',
  }).formatToParts(new Date(doc.createdAt))
  const value = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '1'
  return {
    day: String(Number(value('day'))),
    month: Number(value('month')) - 1,
  }
}

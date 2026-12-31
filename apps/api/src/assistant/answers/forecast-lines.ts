import type { ForecastDto } from '#/forecast'
import type { AssistantRowDto } from '../dto/reply.dto'

type Line = 'now' | 'debits' | 'credits' | 'daily'

/**
 * « Fais-moi une prévision » (#1551): how the end of the month is reached.
 * What there is, the bills and the money expected, by name, then what the
 * days usually cost, said to be an estimate. A line at 0 € is left out.
 */
export function forecastLines(forecast: ForecastDto): AssistantRowDto[] {
  const { accounts, items, estimate } = forecast
  const names = (direction: 'debit' | 'credit') =>
    namesOf(items.filter((item) => item.direction === direction))
  const now = accounts.length > 1 ? 'Sur les comptes' : 'Sur le compte'
  const { startingBalanceCents, expectedDebitsCents, expectedCreditsCents } =
    forecast
  return [
    line('now', now, startingBalanceCents),
    line('debits', 'Factures', -Math.abs(expectedDebitsCents), names('debit')),
    line(
      'credits',
      'Rentrées',
      Math.abs(expectedCreditsCents),
      names('credit'),
    ),
    line(
      'daily',
      'Courses, sorties…',
      roughly(estimate?.totalCents ?? 0),
      'estimation',
    ),
  ].filter(({ id, amountCents }) => id === 'now' || amountCents !== 0)
}

/**
 * A guess to the cent would look like a known amount (the owner,
 * 2026-12-31): to the nearest 50 €, 10 € under 100 €, 1 € under 10 €.
 */
export function roughly(cents: number): number {
  const size = Math.abs(cents)
  const step = size >= 10_000 ? 5_000 : size >= 1_000 ? 1_000 : 100
  // Never -0.
  return Math.sign(cents) * Math.round(size / step) * step || 0
}

const line = (
  id: Line,
  name: string,
  amountCents: number,
  detail?: string,
): AssistantRowDto => ({
  kind: 'forecast',
  id,
  name,
  amountCents,
  wholeEuros: true,
  date: null,
  detail,
})

/** « Loyer et 3 autres »: one line on a phone. */
function namesOf(items: readonly { name: string }[]): string | undefined {
  const [first, ...others] = new Set(items.map(({ name }) => name))
  if (others.length === 0) return first
  return `${first} et ${others.length} autre${others.length > 1 ? 's' : ''}`
}

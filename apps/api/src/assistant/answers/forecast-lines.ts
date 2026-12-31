import type { ForecastDto } from '#/forecast'
import type { AssistantRowDto } from '../dto/reply.dto'

interface Line {
  /** Its mark on the web and in the app. */
  id: 'now' | 'debits' | 'credits' | 'daily'
  name: string
  amountCents: number
  detail?: string
}

/**
 * « Fais-moi une prévision » (#1551): how the end of the month is reached.
 * What there is, the bills and the money expected, by name, then what the
 * days usually cost, said to be an estimate. A line at 0 € is left out.
 */
export function forecastLines(forecast: ForecastDto): AssistantRowDto[] {
  const { accounts, items, estimate } = forecast
  const names = (direction: 'debit' | 'credit') =>
    namesOf(items.filter((item) => item.direction === direction))
  const lines: Line[] = [
    {
      id: 'now',
      name: accounts.length > 1 ? 'Sur les comptes' : 'Sur le compte',
      amountCents: forecast.startingBalanceCents,
    },
    {
      id: 'debits',
      name: 'Factures',
      amountCents: -Math.abs(forecast.expectedDebitsCents),
      detail: names('debit'),
    },
    {
      id: 'credits',
      name: 'Rentrées',
      amountCents: Math.abs(forecast.expectedCreditsCents),
      detail: names('credit'),
    },
    {
      id: 'daily',
      name: 'Courses, sorties…',
      amountCents: roughly(estimate?.totalCents ?? 0),
      detail: 'estimation',
    },
  ]
  return lines
    .filter(({ id, amountCents }) => id === 'now' || amountCents !== 0)
    .map((line) => ({
      ...line,
      kind: 'forecast',
      wholeEuros: true,
      date: null,
    }))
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

/** « Loyer et 3 autres »: one line on a phone. */
function namesOf(items: readonly { name: string }[]): string | undefined {
  const [first, ...others] = new Set(items.map(({ name }) => name))
  if (others.length === 0) return first
  return `${first} et ${others.length} autre${others.length > 1 ? 's' : ''}`
}

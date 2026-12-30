import type { ForecastDto } from '#/forecast'
import type { AssistantRowDto } from '../dto/reply.dto'
import { fact } from './at-a-glance'

/**
 * « Fais-moi une prévision » (#1551): how the end of the month is reached.
 * What there is, what is still to pay, to receive and to live on: the lines
 * add up to the figure above them, and one that is 0 € is left out.
 */
export function forecastLines(forecast: ForecastDto): AssistantRowDto[] {
  const { accounts, items, estimate } = forecast
  const count = (direction: 'debit' | 'credit') =>
    items.filter((item) => item.direction === direction).length
  const lines: [id: string, name: string, cents: number, detail?: string][] = [
    [
      'now',
      accounts.length > 1 ? 'Sur les comptes' : 'Sur le compte',
      forecast.startingBalanceCents,
    ],
    [
      'debits',
      'À payer',
      -Math.abs(forecast.expectedDebitsCents),
      `${plural(count('debit'), 'prélèvement')}`,
    ],
    [
      'credits',
      'À recevoir',
      Math.abs(forecast.expectedCreditsCents),
      `${plural(count('credit'), 'rentrée')}`,
    ],
    [
      'daily',
      'Au quotidien',
      estimate?.totalCents ?? 0,
      estimate ? `estimé, ${plural(estimate.days, 'jour')}` : undefined,
    ],
  ]
  return lines
    .filter(([id, , cents]) => id === 'now' || cents !== 0)
    .map(([id, name, amountCents, detail]) =>
      fact(id, name, { amountCents, detail }),
    )
}

const plural = (count: number, word: string) =>
  `${count} ${word}${count > 1 ? 's' : ''}`

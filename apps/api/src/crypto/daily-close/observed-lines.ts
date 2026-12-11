import { parisToday } from '#/common/calendar'
import type { LoadedCostBasis } from '../cost-basis.service'
import { formatQuantity } from '../imports/quantity'
import { type DayLine, parisDayEnd } from './daily-values'

/**
 * A wallet's or manual account's quantities at the end of each day from its
 * observed movements (#373) and, on a wallet, its imported history (#426:
 * the observed ones are what it does not explain), or null when it has
 * none: the first day of its movements and the lines held at a day's end.
 */
export function observedLines(
  basis: Pick<LoadedCostBasis, 'movements'>,
  accountId: string,
): { first: string; on: (day: string) => DayLine[] } | null {
  const movements = [...basis.movements.values()]
    .filter(
      (movement) =>
        movement.accountId === accountId && movement.assetId !== null,
    )
    .sort((a, b) => a.at - b.at)
  if (movements.length === 0) return null
  return {
    first: parisToday(new Date(movements[0].at)),
    on: (day) => {
      const end = parisDayEnd(day).getTime()
      const held = new Map<string, bigint>()
      for (const movement of movements) {
        if (movement.at >= end) break
        held.set(
          movement.assetId!,
          (held.get(movement.assetId!) ?? 0n) + movement.quantity,
        )
      }
      return [...held]
        .filter(([, units]) => units > 0n)
        .map(([assetId, units]) => ({
          assetId,
          quantity: formatQuantity(units),
          investedCents: null,
        }))
    },
  }
}

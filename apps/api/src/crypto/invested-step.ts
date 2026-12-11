import type { CostBasis, InvestedStep } from './cost-basis'

/** The account's invested step in force just before `at` (epoch ms). */
export function stepBefore(
  basis: Pick<CostBasis, 'steps'>,
  accountId: string,
  at: number,
): InvestedStep | null {
  const list = basis.steps.get(accountId)
  if (!list || list.length === 0 || list[0].at >= at) return null
  let low = 0
  let high = list.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (list[middle].at < at) low = middle
    else high = middle - 1
  }
  return list[low]
}

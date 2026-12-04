import type { AccountListItem } from './AccountList'

/**
 * The crypto accounts as one row of the investments (#713): their total,
 * gain and latest value, opening the Crypto page, where each of them is.
 * Null without any.
 */
export function cryptoRow(rows: AccountListItem[]): AccountListItem | null {
  if (rows.length === 0) return null
  if (rows.length === 1) {
    return {
      ...rows[0],
      id: 'crypto',
      name: 'Crypto',
      institution: null,
      link: 'crypto',
    }
  }
  const known = rows.filter((row) => row.valueCents !== null)
  const dates = rows
    .map((row) => row.valueDate)
    .filter((date): date is string => date !== null)
    .sort()
  return {
    id: 'crypto',
    name: 'Crypto',
    type: 'crypto',
    institution: null,
    valueCents:
      known.length === 0
        ? null
        : known.reduce((total, row) => total + (row.valueCents ?? 0), 0),
    valueDate: dates.at(-1) ?? null,
    gainCents: rows.every((row) => row.gainCents != null)
      ? rows.reduce((total, row) => total + (row.gainCents ?? 0), 0)
      : null,
    returnRate: null,
    stale: rows.some((row) => row.stale),
    link: 'crypto',
  }
}

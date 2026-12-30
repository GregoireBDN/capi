import { describe, expect, it } from 'vitest'
import { Route as budget } from '../routes/_app/budget'
import { Route as monthReview } from '../routes/_app/month-review'
import { Route as yearReview } from '../routes/_app/year-review'
import { Route as documents } from '../routes/_app/documents'
import { Route as accounts } from '../routes/_app/accounts.index'
import { Route as transactions } from '../routes/_app/transactions'

type Validate = (search: Record<string, unknown>) => Record<string, unknown>

/** What the page reads: the check's answer laid over the address (#1758). */
function seenByPage(
  route: { options: { validateSearch?: unknown } },
  address: Record<string, unknown>,
) {
  const validate = route.options.validateSearch as Validate
  const merged = { ...address, ...validate(address) }
  for (const key of Object.keys(merged)) {
    if (merged[key] === undefined) delete merged[key]
  }
  return merged
}

const SCRIPT = '<script>alert(1)</script>'

describe('a wrong value in the address opens the page on its default', () => {
  it.each(['abc', '2026-13', '2026-00', SCRIPT, 202611])(
    'a month: %j',
    (month) => {
      expect(seenByPage(budget, { month })).toEqual({})
      expect(seenByPage(monthReview, { month })).toEqual({})
    },
  )

  it.each(['abc', SCRIPT, -1])('a year: %j', (year) => {
    expect(seenByPage(yearReview, { year })).toEqual({})
  })

  it.each(['abc', SCRIPT, 12])('an id: %j', (document) => {
    expect(seenByPage(documents, { document })).toEqual({})
  })

  it.each(['oui', SCRIPT, 2])('a flag: %j', (soldes) => {
    expect(seenByPage(accounts, { soldes })).toEqual({})
  })

  it('a key no page knows', () => {
    expect(seenByPage(transactions, { inconnu: SCRIPT })).toEqual({})
  })

  it('a right value stays', () => {
    expect(seenByPage(budget, { month: '2026-11' })).toEqual({
      month: '2026-11',
    })
    expect(seenByPage(accounts, { soldes: '1' })).toEqual({ soldes: true })
  })
})

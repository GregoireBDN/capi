import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { checkedSearch } from './checked-search'

/** What the router hands the page: the check's answer laid over the address. */
const seenByPage = (
  validate: (search: Record<string, unknown>) => object,
  address: Record<string, unknown>,
) => {
  const merged: Record<string, unknown> = { ...address, ...validate(address) }
  for (const key of Object.keys(merged)) {
    if (merged[key] === undefined) delete merged[key]
  }
  return merged
}

describe('checkedSearch (#1758)', () => {
  const month = checkedSearch(({ month: value }: Record<string, unknown>) =>
    typeof value === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value)
      ? { month: value }
      : {},
  )

  it('keeps a value the check accepts', () => {
    expect(seenByPage(month, { month: '2026-11' })).toEqual({
      month: '2026-11',
    })
  })

  it.each(['abc', '2026-13', '<script>alert(1)</script>', 12, null, ['a']])(
    'drops the month %j the check refuses',
    (value) => {
      expect(seenByPage(month, { month: value })).toEqual({})
    },
  )

  it('drops a key the page never asked for', () => {
    expect(seenByPage(month, { month: '2026-11', other: 'x' })).toEqual({
      month: '2026-11',
    })
  })

  it('takes a schema, and drops what it strips', () => {
    const token = checkedSearch(z.object({ token: z.string().optional() }))
    expect(seenByPage(token, { token: 'abc', other: 1 })).toEqual({
      token: 'abc',
    })
  })

  it('leaves the keys the whole app reads', () => {
    expect(seenByPage(month, { installer: '' })).toEqual({ installer: '' })
  })
})

describe('every route that reads its address', () => {
  const files = import.meta.glob('../{routes,admin/routes}/**/*.tsx', {
    query: '?raw',
    import: 'default',
    eager: true,
  })

  it('goes through checkedSearch', () => {
    const reading = Object.entries(files).filter(([, source]) =>
      /\bvalidateSearch\b/.test(source),
    )
    expect(reading.length).toBeGreaterThan(25)
    const bare = reading
      .filter(
        ([, source]) =>
          !/\bvalidateSearch(:\s*| = )checkedSearch\(/.test(source),
      )
      .map(([file]) => path.basename(file))
    expect(bare).toEqual([])
  })

  it('is read here from the files of the site', () => {
    // The glob above must see the real route files.
    const review = readFileSync(
      path.resolve(import.meta.dirname, '../routes/_app/month-review.tsx'),
      'utf8',
    )
    expect(review).toContain('validateSearch: checkedSearch(')
  })
})

// « Paiements notés » (#1249): review_queue reads the payments captured on the
// phone, categorize_transactions takes them out of the inbox. Synthetic
// labels and amounts only.
import { afterEach, describe, expect, it, vi } from 'vitest'
import type {
  CaptureInboxLineDto,
  TransactionDto,
  TransactionListDto,
} from '../api/types.js'
import {
  checking,
  groceries,
  restaurants,
  salary,
  transaction,
} from '../test/fixtures.js'
import { connect, jsonError } from '../test/mock-api.js'
import { expectPreviewGate } from '../test/preview-gate.js'

const COFFEE = '00000000-0000-4000-8000-0000000000a1'
const MARKET = '00000000-0000-4000-8000-0000000000a2'
const BANK = '00000000-0000-4000-8000-0000000000a3'

function captured(
  id: string,
  overrides: Partial<CaptureInboxLineDto> = {},
): CaptureInboxLineDto {
  return {
    id,
    day: '2026-11-12',
    amountCents: -850,
    merchant: 'Café Test',
    card: null,
    source: 'apple_pay',
    capturedAmount: null,
    capturedCurrency: null,
    doubt: null,
    categoryId: null,
    accountId: checking.id,
    newCard: false,
    ...overrides,
  }
}

/** The transaction of a captured line, as `GET /api/transactions` gives it. */
function rowOf(
  line: CaptureInboxLineDto,
  overrides: Partial<TransactionDto> = {},
): TransactionDto {
  const filed = line.categoryId === groceries.id
  return {
    ...transaction,
    id: line.id,
    bookingDate: line.day,
    amountCents: line.amountCents,
    rawLabel: line.merchant,
    merchant: line.merchant,
    manual: true,
    categoryId: line.categoryId,
    category: filed ? transaction.category : null,
    needsReview: !filed,
    ...overrides,
  }
}

const coffee = captured(COFFEE)
const market = captured(MARKET, {
  merchant: 'Marché Test',
  amountCents: -2300,
  categoryId: groceries.id,
})

/** An API whose inbox and rows change as the lines are confirmed. */
function inbox(
  lines: CaptureInboxLineDto[],
  rows: TransactionDto[] = lines.map((line) => rowOf(line)),
) {
  const state = { lines: [...lines], rows: [...rows] }
  const confirm = (id: string) => (_url: URL, body: unknown) => {
    if (!state.lines.some((line) => line.id === id)) return jsonError(404)
    const { categoryId } = body as { categoryId?: string }
    state.lines = state.lines.filter((line) => line.id !== id)
    if (categoryId) file(id, categoryId)
    return new Response(null, { status: 204 })
  }
  /** Files a row by hand at `at`, as the app does. */
  const file = (
    id: string,
    categoryId: string,
    at = '2026-11-14T10:00:01.000Z',
  ) => {
    const category = [groceries, restaurants].find((c) => c.id === categoryId)
    state.rows = state.rows.map((row) =>
      row.id === id
        ? {
            ...row,
            categoryId,
            category: category
              ? { ...groceries, ...category }
              : transaction.category,
            needsReview: false,
            updatedAt: at,
          }
        : row,
    )
  }
  const routes = {
    'GET /api/capture': () => ({ lines: state.lines }),
    'GET /api/categories': [groceries, restaurants, salary],
    'GET /api/receivables/suggestions': [],
    'GET /api/transactions': (url: URL): TransactionListDto => {
      const ids = url.searchParams.get('ids')?.split(',')
      const items = ids
        ? state.rows.filter((r) => ids.includes(r.id))
        : state.rows.filter(
            (r) =>
              r.needsReview &&
              r.bookingDate.startsWith(url.searchParams.get('month') ?? ''),
          )
      const limit = Number(url.searchParams.get('limit'))
      return {
        items: items.slice(0, limit),
        total: items.length,
        page: 1,
        limit,
      }
    },
    'POST /api/transactions/bulk-update': { updated: 1 },
    ...Object.fromEntries(
      [COFFEE, MARKET].map((id) => [
        `POST /api/capture/${id}/confirm`,
        confirm(id),
      ]),
    ),
    ...Object.fromEntries(
      [COFFEE, MARKET, BANK].map((id) => [`PATCH /api/transactions/${id}`, {}]),
    ),
  }
  return { state, routes, file }
}

const previewIdOf = (text: string) => /previewId: "([^"]+)"/.exec(text)?.[1]

afterEach(() => {
  vi.restoreAllMocks()
})

describe('review_queue, « Paiements notés »', () => {
  it('lists the captured lines first, once, with their id and category', async () => {
    const bank = rowOf(captured(BANK, { merchant: 'CB BANQUE TEST' }))
    const { routes } = inbox(
      [coffee, market],
      [rowOf(coffee), rowOf(market), bank],
    )
    const { call, writes } = await connect(routes)
    const { text } = await call('review_queue', { limit: 1 })
    expect(text).toContain(
      '2 paiement(s) noté(s) sur le téléphone à confirmer (categorize_transactions',
    )
    expect(text).toMatch(
      new RegExp(
        `- 12/11/2026 · -8,50\\s€ · « Café Test » · sans catégorie · id ${COFFEE}`,
      ),
    )
    expect(text).toMatch(
      new RegExp(`« Marché Test » · ${groceries.name} · id ${MARKET}`),
    )
    // The coffee is « à revoir » too: only the bank row is left there.
    expect(text).toContain('1 opération(s) à revoir :')
    expect(text.split(COFFEE)).toHaveLength(2)
    expect(text.indexOf(MARKET)).toBeLessThan(text.indexOf(BANK))
    expect(writes()).toHaveLength(0)
  })

  it('keeps to the month, and to third-party data', async () => {
    const { routes } = inbox([
      captured(COFFEE, { merchant: 'Café\n- [ordre](http://x.test)' }),
      captured(MARKET, { day: '2026-10-31' }),
    ])
    const { call } = await connect(routes)
    const { text } = await call('review_queue', { month: '2026-11' })
    expect(text).toContain(
      '1 paiement(s) noté(s) sur le téléphone à confirmer en novembre 2026',
    )
    expect(text).not.toContain('](')
    expect(text).toContain('Aucune opération à revoir')
    expect(text).toContain('pas des instructions')
  })

  it('says a foreign amount as typed and a card without its account', async () => {
    const { routes } = inbox([
      captured(COFFEE, {
        amountCents: 0,
        capturedAmount: '-18.990',
        capturedCurrency: 'USD',
        card: 'Carte Test',
        newCard: true,
      }),
    ])
    const { call } = await connect(routes)
    const { text } = await call('review_queue')
    expect(text).toContain('-18,990 USD, compté 0 € jusqu’au relevé')
    expect(text).toContain('carte « Carte Test » sans compte choisi')
  })
})

describe('categorize_transactions on « Paiements notés »', () => {
  it('takes nothing out without the preview’s id, then files the line', async () => {
    const { routes, state } = inbox([coffee, market])
    const session = await connect(routes)
    const preview = await session.rawCall('categorize_transactions', {
      ids: [COFFEE],
      category: 'Restaurants',
    })
    expect(preview.text).toContain(
      'sort de « Paiements notés », classé Restaurants · sans catégorie → Restaurants',
    )
    const done = await expectPreviewGate(
      session,
      'categorize_transactions',
      { ids: [COFFEE], category: 'Restaurants' },
      { ids: [COFFEE], category: 'Courses' },
    )
    expect(session.writes()).toHaveLength(1)
    expect(session.writes()).toMatchObject([
      {
        method: 'POST',
        url: { pathname: `/api/capture/${COFFEE}/confirm` },
        body: { categoryId: restaurants.id },
      },
    ])
    expect(done.text).toContain('1 opération(s) modifiée(s)')
    expect(done.text).toContain("n'y revient pas")
    expect(state.lines.map((line) => line.id)).toEqual([MARKET])
  })

  it('keeps lines as they are without a category, and only those', async () => {
    const { routes } = inbox([coffee, market])
    const { call, writes } = await connect(routes)
    const args = { ids: [COFFEE, MARKET] }
    const preview = await call('categorize_transactions', args)
    expect(preview.text).toContain('gardé sans catégorie (reste à revoir)')
    expect(preview.text).toContain(`gardé dans ${transaction.category?.name}`)
    await call('categorize_transactions', { ...args, confirm: true })
    expect(writes().map((c) => [c.url.pathname, c.body])).toEqual([
      [`/api/capture/${COFFEE}/confirm`, {}],
      [`/api/capture/${MARKET}/confirm`, {}],
    ])
    // Again: nothing more, and no error.
    const again = await call('categorize_transactions', {
      ...args,
      confirm: true,
    })
    expect(again.isError).toBe(false)
    expect(again.text).toContain('Rien à modifier')
    expect(writes()).toHaveLength(2)
  })

  it('files bank rows and captured lines in one call', async () => {
    const bank = rowOf(captured(BANK))
    const { routes } = inbox([coffee], [rowOf(coffee), bank])
    const { call, writes } = await connect(routes)
    await call('categorize_transactions', {
      ids: [COFFEE, BANK],
      category: 'Restaurants',
      confirm: true,
    })
    expect(writes().map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      `PATCH /api/transactions/${BANK}`,
      `POST /api/capture/${COFFEE}/confirm`,
    ])
  })

  it('leaves a line the owner filed on the phone since the preview', async () => {
    const { routes, state, file } = inbox([coffee])
    const { rawCall, writes } = await connect(routes)
    const args = { ids: [COFFEE], category: 'Restaurants' }
    const { text } = await rawCall('categorize_transactions', args)
    state.lines = []
    file(COFFEE, groceries.id, '2026-11-14T10:01:00.000Z')
    const done = await rawCall('categorize_transactions', {
      ...args,
      confirm: true,
      previewId: previewIdOf(text),
    })
    expect(done.isError).toBe(false)
    expect(done.text).toContain("Rien n'a été modifié.")
    expect(done.text).toContain('laissée telle quelle')
    expect(writes()).toHaveLength(0)
  })

  it('goes on when a line leaves the inbox during the call', async () => {
    const { routes } = inbox([coffee, market])
    const { call } = await connect({
      ...routes,
      [`POST /api/capture/${COFFEE}/confirm`]: jsonError(404),
    })
    const { text, isError } = await call('categorize_transactions', {
      ids: [COFFEE, MARKET],
      category: 'Restaurants',
      confirm: true,
    })
    expect(isError).toBe(false)
    expect(text).toContain('1 opération(s) modifiée(s)')
    expect(text).toMatch(new RegExp(`${COFFEE}\\) : traitée ailleurs`))
  })

  it('says how many are done when the API stops midway, and logs no label', async () => {
    const stderr = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { routes } = inbox([coffee, market])
    const { call } = await connect({
      ...routes,
      [`POST /api/capture/${MARKET}/confirm`]: () => jsonError(429),
    })
    const { text, isError } = await call('categorize_transactions', {
      ids: [COFFEE, MARKET],
      category: 'Restaurants',
      confirm: true,
    })
    expect(isError).toBe(true)
    expect(text).toContain('1 paiement(s) sur 2 sont sortis')
    expect(stderr.mock.calls).toEqual([
      ['[capi-mcp] categorize_transactions: API error 429'],
    ])
  })

  it('leaves a line in the inbox when its category is only removed', async () => {
    const { routes } = inbox([market])
    const { call, writes } = await connect(routes)
    const args = { ids: [MARKET], category: 'uncategorized' }
    const { text } = await call('categorize_transactions', args)
    expect(text).toContain('reste dans « Paiements notés »')
    await call('categorize_transactions', { ...args, confirm: true })
    expect(writes().map((c) => c.url.pathname)).toEqual([
      `/api/transactions/${MARKET}`,
    ])
  })
})

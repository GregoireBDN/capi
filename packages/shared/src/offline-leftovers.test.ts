import { describe, expect, it, vi } from 'vitest'
import { addedText, refusedWords, sendLeftovers } from './offline-leftovers'
import type { Leftover } from './offline-leftovers'

/** What still waited on a phone (#1624). Synthetic data. */

const leftover = (id: string, own: Partial<Leftover> = {}): Leftover => ({
  id,
  fields: {
    amountCents: 1250,
    kind: 'expense',
    direction: 'out',
    categoryId: 'category',
    bookingDate: '2026-12-23',
    label: 'Boulangerie fictive',
    accountId: 'account',
    isOneOff: false,
    note: null,
  },
  addedAt: 1,
  edits: 0,
  sentAt: null,
  removed: false,
  ...own,
})

/** An error that holds its status, null for no answer. */
class Failure extends Error {
  constructor(readonly status: number | null) {
    super()
  }
}
const fails = (status: number | null) => () =>
  Promise.reject(new Failure(status))

function server(known: string[] = []) {
  const rows = new Set(known)
  return {
    me: vi.fn(() => Promise.resolve<string | null>('me')),
    send: vi.fn(({ id }: Leftover) => {
      const created = !rows.has(id)
      rows.add(id)
      return Promise.resolve({ id: `row-${id}`, created })
    }),
    update: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    statusOf: (error: unknown) =>
      error instanceof Failure ? error.status : null,
  }
}

const sent = (api: ReturnType<typeof server>) =>
  api.send.mock.calls.map(([{ id }]) => id)

describe('sending what waited', () => {
  it('sends everything, oldest first', async () => {
    const api = server()
    const report = await sendLeftovers(
      'me',
      [leftover('b', { addedAt: 2 }), leftover('a')],
      api,
    )
    expect(sent(api)).toEqual(['a', 'b'])
    expect(report).toEqual({ done: ['a', 'b'], added: 2, refused: [] })
  })

  it('sends nothing into the account of another user', async () => {
    const api = server()
    api.me.mockResolvedValue('other')
    const report = await sendLeftovers('me', [leftover('a')], api)
    expect(api.send).not.toHaveBeenCalled()
    expect(report.done).toEqual([])
  })

  it('corrects the row an earlier send had written', async () => {
    const api = server(['a'])
    const entry = leftover('a', { edits: 1, sentAt: 0 })
    await sendLeftovers('me', [entry], api)
    expect(api.update).toHaveBeenCalledWith('row-a', entry.fields)
  })

  it('leaves the row as it is when nothing changed since', async () => {
    const api = server(['a'])
    await sendLeftovers('me', [leftover('a', { sentAt: 0 })], api)
    expect(api.update).not.toHaveBeenCalled()
  })

  it('deletes what the user had removed, even already gone', async () => {
    const api = server(['a'])
    api.remove.mockImplementation(fails(404))
    const report = await sendLeftovers(
      'me',
      [leftover('a', { sentAt: 0, removed: true })],
      api,
    )
    expect(api.remove).toHaveBeenCalledWith('row-a')
    expect(report).toEqual({ done: ['a'], added: 0, refused: [] })
  })

  it.each([null, 401, 423, 426, 429, 503])(
    'stops on %s and keeps the rest for the next opening',
    async (status) => {
      const api = server()
      api.send.mockImplementationOnce(fails(status))
      const report = await sendLeftovers(
        'me',
        [leftover('a'), leftover('b', { addedAt: 2 })],
        api,
      )
      expect(sent(api)).toEqual(['a'])
      expect(report).toEqual({ done: [], added: 0, refused: [] })
    },
  )

  it('goes on past one the server fails on, which stays', async () => {
    const api = server()
    api.send.mockImplementationOnce(fails(500))
    const report = await sendLeftovers(
      'me',
      [leftover('a'), leftover('b', { addedAt: 2 })],
      api,
    )
    expect(report).toEqual({ done: ['b'], added: 1, refused: [] })
  })

  it('hands back what the API refuses, to tell the user', async () => {
    const api = server()
    const entry = leftover('a')
    api.send.mockImplementationOnce(fails(400))
    const report = await sendLeftovers('me', [entry], api)
    expect(report).toEqual({ done: [], added: 0, refused: [entry] })
  })
})

describe('the words', () => {
  it('counts what was added', () => {
    expect(addedText(1)).toBe('1 opération notée sans réseau, ajoutée')
    expect(addedText(2)).toBe('2 opérations notées sans réseau, ajoutées')
  })

  it('names what is to type again, and no missing name', () => {
    const { fields } = leftover('b')
    const words = refusedWords([
      leftover('a'),
      leftover('b', { fields: { ...fields, label: null, direction: 'in' } }),
    ])
    expect(words.title).toBe('2 opérations à ajouter à la main')
    expect(words.about.replace(/\s/g, ' ')).toBe(
      'Boulangerie fictive · -12,50 € · 23 déc. 12,50 € · 23 déc.',
    )
  })
})

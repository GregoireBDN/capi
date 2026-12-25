import { describe, expect, it } from 'vitest'
import type { JournalEntry } from './assistant-journal'
import {
  journalAuthor,
  journalDayLabel,
  journalDays,
  journalTarget,
  journalTime,
  journalTitle,
} from './assistant-journal'

const ROW = '0b6f8a52-3c1d-4e8f-9a7b-2d5c6e1f0a9b'

function entry(over: Partial<JournalEntry> = {}): JournalEntry {
  return {
    id: 'e1',
    createdAt: '2026-12-13T07:12:00.000Z',
    subject: 'transactions',
    verb: 'changed',
    rowCount: 12,
    rowIds: [ROW],
    month: null,
    access: { kind: 'token', id: 'k', name: 'Claude sur Mac', host: null },
    ...over,
  }
}

describe('assistants journal (#1058)', () => {
  it('says what was done in a few words, singular or plural', () => {
    expect(journalTitle(entry())).toBe('12 opérations modifiées')
    expect(journalTitle(entry({ verb: 'categorized', rowCount: 1 }))).toBe(
      '1 opération classée',
    )
    expect(
      journalTitle(entry({ subject: 'rules', verb: 'added', rowCount: 1 })),
    ).toBe('1 règle créée')
    expect(
      journalTitle(
        entry({ subject: 'months', verb: 'closed', month: '2026-11' }),
      ),
    ).toBe('Novembre clôturé')
    expect(
      journalTitle(
        entry({ subject: 'imports', verb: 'committed', rowCount: 34 }),
      ),
    ).toBe('34 opérations importées')
  })

  it('names the assistant from the connected app’s host or the key’s name', () => {
    expect(journalAuthor(entry())).toBe('Claude')
    expect(
      journalAuthor(
        entry({
          access: {
            kind: 'app',
            id: 'g',
            name: 'ChatGPT',
            host: 'chatgpt.com',
          },
        }),
      ),
    ).toBe('ChatGPT')
    expect(
      journalAuthor(
        entry({
          access: { kind: 'token', id: 'k', name: 'Script budget', host: null },
        }),
      ),
    ).toBe('Script budget')
  })

  it('groups by Paris day, newest first, and says the time in Paris', () => {
    const days = journalDays([
      entry({ createdAt: '2026-12-13T07:13:00.000Z' }),
      entry({ createdAt: '2026-12-12T23:30:00.000Z' }),
      entry({ createdAt: '2026-12-12T20:40:00.000Z' }),
    ])
    // 23:30 UTC on the 12th is 00:30 on the 13th in Paris.
    expect(days.map((d) => [d.day, d.entries.length])).toEqual([
      ['2026-12-13', 2],
      ['2026-12-12', 1],
    ])
    expect(journalTime('2026-12-13T07:12:00.000Z')).toBe('08:12')
    const now = new Date('2026-12-13T10:00:00Z')
    expect(journalDayLabel('2026-12-13', now)).toBe('Aujourd’hui')
    expect(journalDayLabel('2026-12-12', now)).toBe('Hier')
    expect(journalDayLabel('2026-12-10', now)).toBe('Jeudi 10 décembre')
  })

  it('opens the transactions touched, or the page of what it touched', () => {
    expect(journalTarget(entry())).toEqual({ kind: 'transactions', ids: [ROW] })
    expect(
      journalTarget(
        entry({
          subject: 'months',
          verb: 'closed',
          month: '2026-11',
          rowIds: [],
        }),
      ),
    ).toEqual({
      kind: 'page',
      to: '/month-review',
      search: { month: '2026-11' },
    })
    expect(
      journalTarget(entry({ subject: 'accounts', verb: 'valued' })),
    ).toEqual({
      kind: 'page',
      to: `/accounts/${ROW}`,
    })
    expect(journalTarget(entry({ subject: 'rules', verb: 'added' }))).toEqual({
      kind: 'page',
      to: '/rules',
    })
  })
})

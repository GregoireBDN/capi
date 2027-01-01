import { describe, expect, it } from 'vitest'
import {
  causeOfErrorScreen,
  CAUSES_OF,
  keysOf,
  USAGE_BLOCKS,
  USAGE_CAUSES,
  USAGE_SCREENS,
  usageOf,
  usageScreenOf,
} from './usage'
import type { UsageAnswer } from './usage'

const ID = '0b0c1f0e-6f0e-4d0b-9a59-0d1f3b1f9a11'

const answer = (
  method: string,
  path: string,
  status: number,
  more: Partial<UsageAnswer> = {},
) => usageOf({ method, path, status, screen: 'operations', ...more })

describe('usage names (#1523)', () => {
  it('gives every blockage its causes, and every cause a blockage', () => {
    expect(keysOf(CAUSES_OF).sort()).toEqual(keysOf(USAGE_BLOCKS).sort())
    const used = new Set(Object.values(CAUSES_OF).flat())
    expect([...used].sort()).toEqual(keysOf(USAGE_CAUSES).sort())
  })
})

describe('usageScreenOf', () => {
  it.each([
    ['/', 'home'],
    ['/dashboard', 'home'],
    ['/transactions', 'operations'],
    [`/accounts/${ID}`, 'wealth'],
    ['/settings/security', 'settings'],
    ['/bienvenue', 'welcome'],
    ['/demo', 'welcome'],
    ['/auth/login', 'sign_in'],
  ])('%s is %s', (path, screen) => {
    expect(usageScreenOf(path)).toBe(screen)
  })

  it('counts no unknown page, nor one that only starts alike', () => {
    expect(usageScreenOf('/confidentialite')).toBeNull()
    expect(usageScreenOf('/budgetary')).toBeNull()
  })

  it('names every page of the list at least once', () => {
    // Prévision has no page since #1551: its past counts keep their name.
    const gone = ['forecast']
    const paths = [
      '/dashboard',
      '/transactions',
      '/import',
      '/budget',
      '/subscriptions',
      '/accounts',
      '/envelopes',
      '/owed',
      '/month-review',
      '/money-flow',
      '/salary',
      '/documents',
      '/todo',
      '/assistants',
      '/settings',
      '/bienvenue',
      '/auth',
    ]
    expect([...paths.map(usageScreenOf), ...gone].sort()).toEqual(
      keysOf(USAGE_SCREENS).sort(),
    )
  })
})

describe('usageOf', () => {
  it.each([
    ['POST', `/api/imports/${ID}/commit`, 'statement_added'],
    ['POST', '/api/bank-connections/finish', 'bank_linked'],
    ['POST', '/api/accounts', 'account_added'],
    ['POST', '/api/transactions/manual', 'expense_noted'],
    ['POST', `/api/transactions/${ID}/edit`, 'operation_changed'],
    ['PUT', `/api/budgets/${ID}`, 'budget_set'],
    ['POST', '/api/recurring', 'subscription_followed'],
    ['PUT', `/api/transactions/${ID}/shares`, 'expense_shared'],
    ['POST', '/api/envelopes', 'envelope_made'],
    ['POST', '/api/documents', 'document_filed'],
    ['POST', '/api/month-close/2026-11/close', 'month_closed'],
  ])('%s %s is the gesture %s', (method, path, gesture) => {
    expect(answer(method, path, 200)).toEqual({ gesture })
  })

  it('says nothing of another write that worked, nor of a read', () => {
    expect(answer('POST', `/api/imports/${ID}/rows`, 200)).toBeNull()
    expect(answer('GET', '/api/accounts', 200)).toBeNull()
    expect(answer('GET', '/api/accounts', 304)).toBeNull()
  })

  it.each([
    [500, 'server_error'],
    [502, 'server_error'],
    [429, 'too_many_tries'],
    [0, 'no_answer'],
  ] as const)('a write answered %i did not save: %s', (status, cause) => {
    expect(answer('PUT', `/api/budgets/${ID}`, status)).toEqual({
      blockage: { block: 'action_failed', screen: 'operations', cause },
    })
    // A read is tried again: its error screen counts, not each try.
    expect(answer('GET', '/api/budgets', status)).toBeNull()
  })

  it('a write refused did not save', () => {
    expect(answer('POST', '/api/envelopes', 400)).toEqual({
      blockage: {
        block: 'action_failed',
        screen: 'operations',
        cause: 'refused',
      },
    })
  })

  it.each([401, 403, 404, 409, 423, 426])(
    'an expected refusal (%i) is no blockage',
    (status) => {
      expect(answer('POST', '/api/envelopes', status)).toBeNull()
      expect(answer('GET', '/api/envelopes', status)).toBeNull()
    },
  )

  it.each([
    [400, 'Unrecognised CSV format: expected something', 'format_unknown'],
    [400, 'Unrecognised PDF format: expected something', 'pdf_unknown'],
    [400, 'This PDF holds no text', 'pdf_scanned'],
    [400, 'The PDF is protected by a password', 'file_locked'],
    [413, 'Request body is too large', 'file_too_big'],
    [400, 'The file has more than 20000 lines: export less', 'file_too_big'],
    [400, 'The PDF has more than 60 pages', 'file_too_big'],
    [400, 'Something else', 'file_unreadable'],
    [400, undefined, 'file_unreadable'],
  ] as const)('a statement answered %i « %s » is %s', (status, text, cause) => {
    // The API's error filter answers a list of messages.
    for (const message of [text, [text]])
      expect(
        answer('POST', '/api/imports/preview', status, {
          message,
          screen: 'statements',
        }),
      ).toEqual({
        blockage: { block: 'statement_refused', screen: 'statements', cause },
      })
  })

  it('a statement is not refused when Capi fails or asks to wait', () => {
    expect(answer('POST', '/api/imports/preview', 500)).toMatchObject({
      blockage: { block: 'action_failed', cause: 'server_error' },
    })
    expect(answer('POST', '/api/imports/preview', 429)).toMatchObject({
      blockage: { block: 'action_failed', cause: 'too_many_tries' },
    })
  })

  it('never counts its own calls, the sign-in or the background ones', () => {
    for (const path of [
      '/api/usage',
      '/api/auth/login',
      '/api/notifications/devices',
      '/api/profile',
    ])
      expect(answer('POST', path, 500), path).toBeNull()
    expect(answer('PUT', '/api/usage/refusal', 500)).toBeNull()
    expect(answer('GET', '/api/auth/me', 0)).toBeNull()
  })

  it('only gives pairs the database accepts', () => {
    const answers = [0, 400, 413, 429, 500].flatMap((status) =>
      ['GET', 'POST'].flatMap((method) =>
        ['/api/imports/preview', '/api/envelopes'].map((path) =>
          answer(method, path, status),
        ),
      ),
    )
    for (const found of answers) {
      if (!found || !('blockage' in found)) continue
      const { block, cause } = found.blockage
      expect(CAUSES_OF[block]).toContain(cause)
    }
  })
})

describe('causeOfErrorScreen', () => {
  it.each([
    ['offline', 'no_answer'],
    ['server', 'no_answer'],
    ['limited', 'too_many_tries'],
    ['unexpected', 'server_error'],
    ['gone', null],
    ['page', null],
    ['forbidden', null],
  ])('%s: %s', (kind, cause) => {
    expect(causeOfErrorScreen(kind)).toBe(cause)
    if (cause) expect(CAUSES_OF.page_failed).toContain(cause)
  })
})

import { moduleStates } from '@capi/shared/modules'
import { describe, expect, it } from 'vitest'
import type { Todo } from './todos'
import { todosShown } from './todos-shown'

/** « À faire » without a switched-off module's to-dos (#984). Pure. */

const TODOS: Todo[] = [
  { kind: 'import', dataUntil: '2026-11-10', ageDays: 11 },
  { kind: 'close', month: '2026-10', missing: 0 },
  { kind: 'review', count: 2 },
  { kind: 'repayment', count: 1, contactName: 'Camille', amountCents: 1_500 },
  { kind: 'renewal', id: 'x', name: 'Antivirus', renewalDate: '2026-11-30' },
  { kind: 'subscriptions', count: 3 },
  { kind: 'dividends', count: 1 },
  { kind: 'values', count: 1 },
  { kind: 'balances', count: 1 },
]

const kinds = (todos: Todo[]) => todos.map((todo) => todo.kind)

describe('todosShown', () => {
  it('keeps every to-do with every module on', () => {
    const on = moduleStates({
      subscriptions: true,
      'shared-expenses': true,
      investments: true,
      'month-close': true,
    })
    expect(todosShown(TODOS, on)).toEqual(TODOS)
  })

  it('leaves out subscriptions’ and shared expenses’ to-dos when off', () => {
    const states = moduleStates({
      subscriptions: false,
      'shared-expenses': false,
      investments: true,
      'month-close': true,
    })
    expect(kinds(todosShown(TODOS, states))).toEqual([
      'import',
      'close',
      'review',
      'dividends',
      'values',
      'balances',
    ])
  })

  it('keeps the core’s to-dos whatever the switches', () => {
    const off = moduleStates({
      subscriptions: false,
      'shared-expenses': false,
      investments: false,
      'month-close': false,
    })
    expect(kinds(todosShown(TODOS, off))).toEqual([
      'import',
      'review',
      'balances',
    ])
  })
})

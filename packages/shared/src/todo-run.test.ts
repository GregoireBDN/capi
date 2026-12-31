import { describe, expect, it } from 'vitest'
import {
  goToStep,
  itemNow,
  passStep,
  runWith,
  stepBeside,
  stepNow,
  stepStates,
} from './todo-run'

const DAY = '2026-11-21'
const OPEN = ['balances', 'import', 'review']
const start = () => runWith(null, DAY, OPEN)

describe('a day of « À faire » (#1868)', () => {
  it('starts on the first task', () => {
    expect(stepNow(start(), OPEN)).toBe('balances')
  })

  it('goes on by itself once a task is done, and ticks it', () => {
    const run = goToStep(start(), 'balances')
    const left = ['import', 'review']
    expect(stepNow(run, left)).toBe('import')
    expect(stepStates(run, left)).toEqual([
      { key: 'balances', state: 'done' },
      { key: 'import', state: 'now' },
      { key: 'review', state: 'open' },
    ])
  })

  it('goes on after the task just done, then back to those before it', () => {
    const run = goToStep(start(), 'review')
    expect(stepNow(run, ['balances', 'import'])).toBe('balances')
    const middle = goToStep(start(), 'import')
    expect(stepNow(middle, ['balances', 'review'])).toBe('review')
  })

  it('passes a task with « Plus tard », which a tap brings back', () => {
    let run = start()
    for (const key of OPEN) run = passStep(run, key)
    expect(stepNow(run, OPEN)).toBeNull()
    expect(stepNow(goToStep(run, 'import'), OPEN)).toBe('import')
  })

  it('puts a task found meanwhile where the list has it', () => {
    const run = runWith(start(), DAY, ['import', 'capture', 'review', 'budget'])
    expect(run.keys).toEqual([
      'balances',
      'import',
      'capture',
      'review',
      'budget',
    ])
    const first = runWith(run, DAY, ['consent', 'import'])
    expect(first.keys.slice(0, 3)).toEqual(['balances', 'consent', 'import'])
  })

  it('keeps the same run while nothing is new, and forgets it the next day', () => {
    const run = goToStep(start(), 'review')
    expect(runWith(run, DAY, ['import', 'review'])).toBe(run)
    expect(runWith(run, '2026-11-22', ['import'])).toMatchObject({
      keys: ['import'],
      at: null,
    })
  })

  it('swipes between the open tasks, stopping at both ends', () => {
    const run = goToStep(start(), 'balances')
    expect(stepBeside(run, OPEN, 1)).toBe('import')
    expect(stepBeside(run, OPEN, -1)).toBeNull()
    expect(stepBeside(run, ['balances', 'review'], 1)).toBe('review')
  })
})

describe('the things inside a task', () => {
  const items = [{ id: 'a' }, { id: 'b' }]

  it('passes them one by one, then the task', () => {
    const first = passStep(start(), 'review', items)
    expect(first.passed).toEqual([])
    expect(itemNow(first, items)?.id).toBe('b')
    const second = passStep(first, 'review', items)
    expect(second.passed).toEqual(['review'])
    // Opened again, it starts from the first.
    expect(itemNow(second, items)?.id).toBe('a')
  })

  it('has nothing to show without any', () => {
    expect(itemNow(start(), [])).toBeUndefined()
  })
})

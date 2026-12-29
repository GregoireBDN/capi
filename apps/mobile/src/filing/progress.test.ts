import type { FilingChoice } from '@capi/shared/document-filing'
import { beforeEach, expect, it, vi } from 'vitest'
import {
  endProgress,
  moveProgress,
  openProgress,
  sayOf,
  useProgress,
} from './progress'

const kept = vi.hoisted(() => new Map<string, string>())
vi.mock('react', () => ({
  useSyncExternalStore: (_: unknown, value: () => unknown) => value(),
}))
vi.mock('./shared-files', () => ({
  keepProgress: (userId: string, text: string) => kept.set(userId, text),
  keptProgress: (userId: string) => kept.get(userId) ?? null,
}))

const choice: FilingChoice = {
  place: 'other',
  accountIds: [null],
  month: '2026-11',
  transactionId: null,
}

beforeEach(() => {
  kept.clear()
  openProgress('moi')
})

it('starts on the list', () => {
  expect(useProgress()).toEqual({ stage: 'arrival', at: 0, choices: {} })
})

it('left halfway, comes back to the same document and what was said', () => {
  moveProgress({ stage: 'filing', at: 0 })
  sayOf('a', choice)
  moveProgress({ at: 1 })
  openProgress('autre')
  expect(useProgress().stage).toBe('arrival')
  openProgress('moi')
  expect(useProgress()).toEqual({
    stage: 'filing',
    at: 1,
    choices: { a: choice },
  })
})

it('another file shared shows the list again, what was said stays', () => {
  moveProgress({ stage: 'filing', at: 1 })
  sayOf('a', choice)
  moveProgress({ stage: 'arrival' })
  expect(useProgress().choices).toEqual({ a: choice })
})

it('starts afresh once done, or on a text it cannot read', () => {
  moveProgress({ stage: 'filing', at: 3 })
  endProgress()
  expect(useProgress().at).toBe(0)
  for (const text of ['{', '{}', '{"stage":"x","at":1,"choices":{}}']) {
    kept.set('moi', text)
    openProgress('moi')
    expect(useProgress()).toEqual({ stage: 'arrival', at: 0, choices: {} })
  }
})

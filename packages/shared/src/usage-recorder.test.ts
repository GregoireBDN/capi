import { beforeEach, describe, expect, it } from 'vitest'
import { CAUSES_OF } from './usage'
import {
  USAGE_IDLE_MS,
  UsageRecorder,
  usageWeek,
  welcomeLeftAt,
} from './usage-recorder'

const START = Date.parse('2026-12-29T09:00:00.000Z')
const DAY_MS = 86_400_000
const EMPTY = { seconds: 0, screens: [], gestures: [], blockages: [] }

let time = START
let kept: string | null = null
const store = {
  read: () => kept,
  write: (value: string) => {
    kept = value
  },
}
const recorder = () => new UsageRecorder(store, () => time)
const after = (seconds: number) => {
  time += seconds * 1000
}

beforeEach(() => {
  time = START
  kept = null
})

describe('usageWeek', () => {
  it.each([
    // 23:30 in London on Sunday is Monday in Paris.
    ['2026-12-27T22:59:00.000Z', '2026-12-21'],
    ['2026-12-27T23:30:00.000Z', '2026-12-28'],
    ['2026-12-29T09:00:00.000Z', '2026-12-28'],
    ['2027-01-03T12:00:00.000Z', '2026-12-28'],
  ])('%s is in the week of %s', (at, week) => {
    expect(usageWeek(new Date(at))).toBe(week)
  })
})

describe('the time in front of Capi', () => {
  it('counts while Capi is in front, and stops behind', () => {
    const usage = recorder()
    usage.resume()
    after(40)
    usage.pause()
    after(600)
    usage.resume()
    after(20)
    expect(usage.take('app')).toEqual({
      ...EMPTY,
      platform: 'app',
      seconds: 60,
    })
    expect(usage.take('app')).toBeNull()
  })

  it('stops two minutes after the last touch', () => {
    const usage = recorder()
    usage.resume()
    after(3_600)
    expect(usage.take('web_computer')?.seconds).toBe(USAGE_IDLE_MS / 1000)
    after(3_600)
    expect(usage.take('web_computer')).toBeNull()
    // Back: the time away is not counted.
    usage.touched()
    after(30)
    expect(usage.take('web_computer')?.seconds).toBe(30)
  })

  it('never sends more than a request takes, and keeps the rest', () => {
    const usage = recorder()
    usage.resume()
    for (let i = 0; i < 3; i++) {
      after(60)
      usage.touched()
    }
    expect(usage.take('app')?.seconds).toBe(120)
    expect(usage.take('app')?.seconds).toBe(60)
  })

  it('counts nothing before Capi is in front', () => {
    const usage = recorder()
    after(60)
    usage.touched()
    expect(usage.take('app')).toBeNull()
  })
})

describe('pages and gestures', () => {
  it('counts each once a week, also after a restart', () => {
    const usage = recorder()
    usage.show('/budget')
    usage.show('/dashboard')
    usage.show('/budget/123')
    usage.answered({ method: 'PUT', path: '/api/budgets/1', status: 200 })
    usage.answered({ method: 'PUT', path: '/api/budgets/2', status: 200 })
    expect(usage.take('app')).toMatchObject({
      screens: ['budget', 'home'],
      gestures: ['budget_set'],
    })
    usage.sent()
    const next = recorder()
    next.show('/budget')
    next.show('/owed')
    expect(next.take('app')?.screens).toEqual(['owed'])
  })

  it('starts again the next week', () => {
    const usage = recorder()
    usage.show('/budget')
    usage.take('app')
    usage.sent()
    time += 7 * DAY_MS
    usage.show('/budget')
    expect(usage.take('app')?.screens).toEqual(['budget'])
  })

  it('counts them at the next start when nothing was sent', () => {
    recorder().show('/budget')
    const next = recorder()
    next.show('/budget')
    expect(next.take('app')?.screens).toEqual(['budget'])
  })

  it('survives a store it cannot read', () => {
    kept = '{"week":'
    const usage = recorder()
    usage.show('/budget')
    expect(usage.take('app')?.screens).toEqual(['budget'])
  })

  it('counts nothing for a page outside the list', () => {
    const usage = recorder()
    usage.show('/confidentialite')
    expect(usage.take('app')).toBeNull()
  })

  it('keeps names only on the device: no address, no id', () => {
    const usage = recorder()
    usage.show('/accounts/0b0c1f0e-6f0e-4d0b-9a59-0d1f3b1f9a11')
    usage.sent()
    expect(JSON.parse(kept!)).toEqual({
      week: '2026-12-28',
      names: ['screen:wealth'],
    })
  })
})

describe('blockages', () => {
  it('names the page in front', () => {
    const usage = recorder()
    usage.show('/envelopes')
    usage.answered({ method: 'POST', path: '/api/envelopes', status: 500 })
    usage.failed('server')
    usage.failed('gone')
    expect(usage.take('app')?.blockages).toEqual([
      { block: 'action_failed', screen: 'envelopes', cause: 'server_error' },
      { block: 'page_failed', screen: 'envelopes', cause: 'no_answer' },
    ])
  })

  it('goes with the next send when one fails', () => {
    const usage = recorder()
    usage.resume()
    usage.show('/budget')
    usage.failed('offline')
    after(30)
    const batch = usage.take('app')!
    usage.giveBack(batch)
    after(30)
    usage.show('/owed')
    expect(usage.take('app')).toEqual({
      platform: 'app',
      seconds: 60,
      screens: ['budget', 'owed'],
      gestures: [],
      blockages: batch.blockages,
    })
  })

  it('never holds more than a request takes', () => {
    const usage = recorder()
    usage.show('/budget')
    for (let i = 0; i < 30; i++) usage.failed('server')
    const batch = usage.take('app')!
    expect(batch.blockages).toHaveLength(20)
    usage.failed('server')
    usage.giveBack(batch)
    expect(usage.take('app')?.blockages).toHaveLength(20)
  })
})

describe('welcomeLeftAt', () => {
  it('names each screen of the welcome', () => {
    const steps = [
      'demo',
      'name',
      'ways',
      'guide',
      'bank',
      'accounts',
      'another',
      'balance',
      'reading',
      'month',
      'needs',
      'assistant',
      'connect',
      'key',
    ] as const
    const causes = new Set(steps.map((step) => welcomeLeftAt(step).cause))
    expect([...causes].sort()).toEqual([...CAUSES_OF.welcome_left].sort())
  })
})

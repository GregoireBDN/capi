import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './session-fetch'
import {
  beforeUsageHides,
  forgetUsage,
  startUsage,
  usageAnswered,
  usageBlocked,
  usageFailed,
  usageShown,
  usageTouched,
} from './usage'

interface Phone {
  state: string
  tell: (state: string) => void
  kept: Map<string, string>
}
const phone = vi.hoisted(
  (): Phone => ({
    state: 'active',
    tell: () => undefined,
    kept: new Map(),
  }),
)
const post = vi.hoisted(() => vi.fn())

vi.mock('#/api', () => ({ usageControllerRecord: post }))
vi.mock('expo-router', () => ({ usePathname: () => '/' }))
vi.mock('react-native', () => ({
  AppState: {
    get currentState() {
      return phone.state
    },
    addEventListener: (_name: string, tell: (state: string) => void) => {
      phone.tell = tell
      return { remove: () => (phone.tell = () => undefined) }
    },
  },
}))
vi.mock('./device', () => ({
  usageNames: (id: string) => ({
    read: () => phone.kept.get(id) ?? null,
    write: (value: string) => phone.kept.set(id, value),
  }),
  forgetUsageNames: () => phone.kept.clear(),
}))

const TESTER = '5f0c2a52-7b1d-4c58-9d55-0d6f3d0f4a11'
const SECOND = 1_000
const batches = () =>
  post.mock.calls.map(([call]) => (call as { body: unknown }).body)
const goes = (state: string) => {
  phone.state = state
  phone.tell(state)
}
const call = (method: string, path: string) =>
  new Request(`https://capi.test${path}`, { method })

describe('the testers’ counters in the app (#1681)', () => {
  let stop: () => void
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-29T10:00:00Z') })
    phone.state = 'active'
    phone.kept.clear()
    post.mockReset().mockResolvedValue({})
    stop = startUsage(TESTER)
    usageShown('/')
    vi.advanceTimersByTime(5 * SECOND)
  })
  afterEach(() => {
    stop()
    vi.useRealTimers()
  })

  it('sends the time and the page every minute, from the app', () => {
    vi.advanceTimersByTime(55 * SECOND)
    expect(batches()).toEqual([
      {
        platform: 'app',
        seconds: 60,
        screens: ['home'],
        gestures: [],
        blockages: [],
      },
    ])
  })

  it('stops counting and sends when Capi goes behind', () => {
    goes('inactive')
    vi.advanceTimersByTime(10 * SECOND)
    goes('background')
    expect(batches()).toMatchObject([{ seconds: 5, screens: ['home'] }])
    vi.advanceTimersByTime(120 * SECOND)
    expect(post).toHaveBeenCalledTimes(1)
  })

  it('counts nobody two minutes after the last touch', () => {
    vi.advanceTimersByTime(55 * SECOND)
    usageTouched()
    vi.advanceTimersByTime(600 * SECOND)
    const seconds = batches().map(
      (batch) => (batch as { seconds: number }).seconds,
    )
    expect(seconds.reduce((sum, one) => sum + one)).toBe(180)
  })

  it('keeps the page under a panel', () => {
    usageShown('/budget')
    usageShown('/operation')
    usageFailed('server')
    goes('background')
    expect(batches()).toMatchObject([
      {
        screens: ['home', 'budget'],
        blockages: [
          { block: 'page_failed', screen: 'budget', cause: 'no_answer' },
        ],
      },
    ])
  })

  it('reads a gesture done and a statement refused, never the message', () => {
    usageShown('/import')
    usageAnswered(call('POST', '/api/accounts'))
    usageAnswered(
      call('POST', '/api/imports/preview'),
      new ApiError(400, undefined, {
        message: ['Unrecognised CSV format: CB CAFE 4,50'],
      }),
    )
    goes('background')
    expect(batches()).toMatchObject([
      {
        gestures: ['account_added'],
        blockages: [
          {
            block: 'statement_refused',
            screen: 'statements',
            cause: 'format_unknown',
          },
        ],
      },
    ])
    expect(JSON.stringify(batches())).not.toContain('CAFE')
  })

  it('does not count the calls the iPhone cut while Capi was behind', () => {
    const save = call('PUT', '/api/budgets/12')
    goes('background')
    usageAnswered(save, new ApiError(0))
    goes('active')
    usageAnswered(save, new ApiError(0))
    vi.advanceTimersByTime(4 * SECOND)
    usageAnswered(save, new ApiError(0))
    goes('background')
    expect(
      batches().flatMap((batch) => (batch as { blockages: [] }).blockages),
    ).toHaveLength(1)
  })

  it('tells the welcome before the last send', () => {
    const silence = beforeUsageHides(() =>
      usageBlocked({
        block: 'welcome_left',
        screen: 'welcome',
        cause: 'at_ways',
      }),
    )
    goes('background')
    silence()
    expect(batches()).toMatchObject([
      { blockages: [{ block: 'welcome_left', cause: 'at_ways' }] },
    ])
  })

  it('sends again what got no answer, and lets go what was refused', async () => {
    post.mockRejectedValueOnce(new ApiError(0))
    await vi.advanceTimersByTimeAsync(55 * SECOND)
    await vi.advanceTimersByTimeAsync(60 * SECOND)
    expect(batches().at(-1)).toMatchObject({ seconds: 120, screens: ['home'] })
    expect(phone.kept.get(TESTER)).toContain('screen:home')

    post.mockRejectedValueOnce(new ApiError(400))
    usageTouched()
    await vi.advanceTimersByTimeAsync(60 * SECOND)
    await vi.advanceTimersByTimeAsync(60 * SECOND)
    expect(batches().at(-1)).toMatchObject({ seconds: 60 })
  })

  it('sends nothing more once the tester said no', () => {
    forgetUsage()
    stop()
    expect(post).not.toHaveBeenCalled()
  })
})

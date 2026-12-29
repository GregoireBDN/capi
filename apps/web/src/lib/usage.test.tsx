import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  beforeUsageHides,
  usageAnswered,
  usageBlocked,
  usageFailed,
  usageUnanswered,
  useUsage,
  forgetUsage,
} from './usage'

const api = vi.hoisted(() => ({ usageControllerRecord: vi.fn() }))
vi.mock('#/api', () => api)
const route = vi.hoisted(() => ({ pathname: '/dashboard' }))
vi.mock('@tanstack/react-router', () => ({
  useLocation: ({ select }: { select: (at: typeof route) => string }) =>
    select(route),
}))

/** The testers' counters in the browser (#1523). Synthetic ids only. */

const TESTER: Parameters<typeof useUsage>[0] = {
  id: '00000000-0000-4000-8000-000000000001',
  testerSince: '2026-12-20T09:00:00.000Z',
  usageRefusedAt: null,
}
const KEY = `capi:usage:${TESTER.id}`
const MINUTE = 60_000

const answer = (status: number) =>
  Promise.resolve({ response: new Response(null, { status }) })
const call = (method: string, path: string) =>
  new Request(`http://localhost${path}`, { method })
const batches = () =>
  api.usageControllerRecord.mock.calls.map(
    ([options]) => (options as { body: Record<string, unknown> }).body,
  )

let visibility: DocumentVisibilityState = 'visible'
function show(state: DocumentVisibilityState) {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-29T09:00:00.000Z') })
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
    () => visibility,
  )
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  api.usageControllerRecord.mockReset().mockImplementation(() => answer(204))
  visibility = 'visible'
  route.pathname = '/dashboard'
  localStorage.clear()
  // Forget the recorder of the test before.
  renderHook(() => useUsage({ ...TESTER, testerSince: null })).unmount()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('useUsage', () => {
  it.each([
    ['someone who is not a tester', { ...TESTER, testerSince: null }],
    [
      'a tester who refused',
      { ...TESTER, usageRefusedAt: '2026-12-29T08:00:00.000Z' },
    ],
  ])('sends and keeps nothing for %s', (_who, user) => {
    localStorage.setItem(KEY, '{}')
    const { unmount } = renderHook(() => useUsage(user))
    usageAnswered(
      call('POST', '/api/envelopes'),
      new Response(null, { status: 500 }),
    )
    usageFailed('server')
    vi.advanceTimersByTime(5 * MINUTE)
    show('hidden')
    unmount()
    expect(api.usageControllerRecord).not.toHaveBeenCalled()
    expect(localStorage.length).toBe(0)
  })

  it('sends the time and the page each minute, the page once a week', async () => {
    const { rerender, unmount } = renderHook(() => useUsage(TESTER))
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(batches()).toEqual([
      {
        platform: 'web_computer',
        seconds: 60,
        screens: ['home'],
        gestures: [],
        blockages: [],
      },
    ])
    expect(JSON.parse(localStorage.getItem(KEY)!)).toEqual({
      week: '2026-12-28',
      names: ['screen:home'],
    })

    route.pathname = '/transactions/a-private-id'
    rerender()
    route.pathname = '/dashboard'
    rerender()
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(batches()[1]).toMatchObject({ screens: ['operations'] })
    expect(JSON.stringify(batches())).not.toContain('private')
    unmount()
  })

  it('counts a page once when the shell is drawn again at once', async () => {
    renderHook(() => useUsage(TESTER)).unmount()
    const { unmount } = renderHook(() => useUsage(TESTER))
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(batches().flatMap((batch) => batch.screens)).toEqual(['home'])
    unmount()
  })

  it('sends nothing more once the tester said no', async () => {
    const { rerender } = renderHook((user) => useUsage(user), {
      initialProps: TESTER,
    })
    await act(() => vi.advanceTimersByTimeAsync(MINUTE / 2))
    forgetUsage()
    rerender({ ...TESTER, usageRefusedAt: '2026-12-29T10:00:00.000Z' })
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(batches()).toEqual([])
  })

  it('stops behind, after a last send that outlives the page', async () => {
    const { unmount } = renderHook(() => useUsage(TESTER))
    const stopTelling = beforeUsageHides(() =>
      usageBlocked({
        block: 'welcome_left',
        screen: 'welcome',
        cause: 'at_guide',
      }),
    )
    await act(() => vi.advanceTimersByTimeAsync(20_000))
    show('hidden')
    expect(api.usageControllerRecord).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ keepalive: true }),
    )
    expect(batches()[0]).toMatchObject({
      seconds: 20,
      blockages: [{ block: 'welcome_left', cause: 'at_guide' }],
    })
    await act(() => vi.advanceTimersByTimeAsync(10 * MINUTE))
    expect(api.usageControllerRecord).toHaveBeenCalledOnce()
    stopTelling()
    unmount()
  })

  it.each([
    ['no answer', () => Promise.reject(new TypeError('Failed to fetch')), 120],
    ['an API restarting', () => answer(503), 120],
    // Signed out, or an API that does not know the names: let go.
    ['a refusal', () => answer(400), 60],
  ])('after %s, the next send has %s', async (_what, reply, seconds) => {
    api.usageControllerRecord.mockImplementationOnce(reply)
    const { unmount } = renderHook(() => useUsage(TESTER))
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    window.dispatchEvent(new Event('pointerdown'))
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    expect(batches()[1]).toMatchObject({ seconds })
    unmount()
  })
})

describe('what the calls say', () => {
  async function blockagesAfter(tell: () => void) {
    const { unmount } = renderHook(() => useUsage(TESTER))
    tell()
    await act(() => vi.advanceTimersByTimeAsync(MINUTE))
    unmount()
    return batches()[0]?.blockages
  }

  it('reads why a file was refused, and sends the reason only', async () => {
    route.pathname = '/import'
    const response = Response.json(
      { message: ['Unrecognised CSV format: CB CAFE 4,50'] },
      { status: 400 },
    )
    expect(
      await blockagesAfter(() =>
        usageAnswered(call('POST', '/api/imports/preview'), response),
      ),
    ).toEqual([
      {
        block: 'statement_refused',
        screen: 'statements',
        cause: 'format_unknown',
      },
    ])
    expect(JSON.stringify(batches())).not.toContain('CAFE')
    // The page still reads the answer.
    await expect(response.json()).resolves.toHaveProperty('message')
  })

  it('counts a write with no answer, not one the page cut short', async () => {
    expect(
      await blockagesAfter(() => {
        const write = call('POST', '/api/envelopes')
        usageUnanswered(write, new DOMException('Aborted', 'AbortError'))
        window.dispatchEvent(new Event('pagehide'))
        usageUnanswered(write, new TypeError('Load failed'))
        usageFailed('offline')
        window.dispatchEvent(new Event('pageshow'))
        usageUnanswered(write, new TypeError('Load failed'))
      }),
    ).toEqual([{ block: 'action_failed', screen: 'home', cause: 'no_answer' }])
  })

  it('counts an error screen by its kind', async () => {
    expect(await blockagesAfter(() => usageFailed('server'))).toEqual([
      { block: 'page_failed', screen: 'home', cause: 'no_answer' },
    ])
  })
})

import { afterEach, describe, expect, it, vi } from 'vitest'
import { APP_CONTRACT, isOutdated, setOutdated } from './contract'
import { createCookieJar } from './cookie-jar'
import {
  ApiError,
  createSessionFetch,
  saveFailure,
  sendAgain,
} from './session-fetch'

const ORIGIN = 'https://capi.test'
const REFRESH = `${ORIGIN}/api/auth/refresh`

/** A server that answers `answers` in order for each path. */
function server(answers: Record<string, (number | 'down')[]>) {
  const calls: string[] = []
  const fetch = vi.fn(async (request: Request) => {
    const path = new URL(request.url).pathname
    calls.push(`${request.method} ${path} ${await request.text()}`.trim())
    const status = answers[path].shift()
    if (status === undefined || status === 'down') throw new TypeError('down')
    return new Response(null, { status })
  })
  return { calls, send: createSessionFetch(fetch, REFRESH) }
}

const post = (path: string, body = '{"a":1}') =>
  new Request(`${ORIGIN}${path}`, { method: 'POST', body })

afterEach(() => {
  vi.useRealTimers()
  setOutdated(false)
})

describe('createSessionFetch', () => {
  it("names the app's contract, and knows a 426 as an app too old", async () => {
    const seen: (string | null)[] = []
    const send = createSessionFetch(async (request) => {
      seen.push(request.headers.get('x-capi-app-contract'))
      return new Response(null, { status: seen.length === 1 ? 200 : 426 })
    }, REFRESH)
    expect((await send(post('/api/transactions/manual'))).status).toBe(200)
    expect(isOutdated()).toBe(false)
    expect((await send(post('/api/transactions/manual'))).status).toBe(426)
    expect(seen).toEqual([String(APP_CONTRACT), String(APP_CONTRACT)])
    expect(isOutdated()).toBe(true)
  })

  it('renews an expired session and sends the same request again', async () => {
    const { calls, send } = server({
      '/api/transactions/manual': [401, 201],
      '/api/auth/refresh': [200],
    })
    const response = await send(post('/api/transactions/manual'))
    expect(response.status).toBe(201)
    expect(calls).toEqual([
      'POST /api/transactions/manual {"a":1}',
      'POST /api/auth/refresh',
      'POST /api/transactions/manual {"a":1}',
    ])
  })

  it('renews once for requests refused together', async () => {
    const { calls, send } = server({
      '/api/accounts': [401, 401, 200, 200],
      '/api/auth/refresh': [200],
    })
    const url = `${ORIGIN}/api/accounts`
    const both = await Promise.all([
      send(new Request(url)),
      send(new Request(url)),
    ])
    expect(both.map(({ status }) => status)).toEqual([200, 200])
    expect(calls.filter((call) => call.includes('refresh'))).toHaveLength(1)
  })

  it('answers the 401 when the renewal is refused: signed out', async () => {
    const { send } = server({
      '/api/accounts': [401],
      '/api/auth/refresh': [401],
    })
    const response = await send(new Request(`${ORIGIN}/api/accounts`))
    expect(response.status).toBe(401)
  })

  it.each([
    [503, 503],
    [429, 429],
    ['down' as const, 0],
  ])('is no sign-out when the renewal gives %s', async (answer, status) => {
    const { send } = server({
      '/api/accounts': [401],
      '/api/auth/refresh': [answer],
    })
    await expect(
      send(new Request(`${ORIGIN}/api/accounts`)),
    ).rejects.toMatchObject({ status })
  })

  it('never renews for a wrong password or code', async () => {
    const { calls, send } = server({
      '/api/auth/login': [401],
      '/api/auth/second-factor/verify': [401],
      '/api/auth/oidc/password': [401],
    })
    expect((await send(post('/api/auth/login'))).status).toBe(401)
    expect((await send(post('/api/auth/second-factor/verify'))).status).toBe(
      401,
    )
    expect((await send(post('/api/auth/oidc/password'))).status).toBe(401)
    expect(calls).toHaveLength(3)
  })

  it('gives up on a server that never answers', async () => {
    vi.useFakeTimers()
    const send = createSessionFetch(
      (_request, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error()))
        }),
      REFRESH,
    )
    const answer = expect(
      send(new Request(`${ORIGIN}/api/accounts`)),
    ).rejects.toMatchObject({ status: 0 })
    await vi.advanceTimersByTimeAsync(10_000)
    await answer
  })
})

describe('the session kept by the phone', () => {
  /** Answers with the cookies given for the nth call; notes what it was sent. */
  function setUp(answers: [status: number, setCookie?: string][]) {
    const jar = createCookieJar({ read: () => null, write: () => undefined })
    const sent: (string | null)[] = []
    const inits: (RequestInit | undefined)[] = []
    const send = createSessionFetch(
      async (request, init) => {
        sent.push(request.headers.get('cookie'))
        inits.push(init)
        const [status, setCookie] = answers.shift() ?? [500]
        await Promise.resolve()
        return new Response(null, {
          status,
          headers: setCookie ? { 'set-cookie': setCookie } : {},
        })
      },
      REFRESH,
      jar,
    )
    return { jar, sent, inits, send }
  }
  const get = () => new Request(`${ORIGIN}/api/accounts`)

  it('sends the renewed cookies with the request sent again', async () => {
    const { sent, inits, send } = setUp([
      [200, 'token=old; Path=/, refresh_token=r1; Path=/'],
      [401],
      [200, 'token=new; Path=/, refresh_token=r2; Path=/'],
      [200],
    ])
    await send(post('/api/auth/login'))
    expect((await send(get())).status).toBe(200)
    expect(sent).toEqual([
      null,
      'token=old; refresh_token=r1',
      'token=old; refresh_token=r1',
      'token=new; refresh_token=r2',
    ])
    // The system neither sends nor stores a cookie of its own.
    expect(inits.every((init) => init?.credentials === 'omit')).toBe(true)
  })

  it('keeps the session when the renewal gets no answer', async () => {
    const { jar, send } = setUp([
      [200, 'refresh_token=r1; Path=/'],
      [401],
      [503],
    ])
    await send(post('/api/auth/login'))
    await expect(send(get())).rejects.toMatchObject({ status: 503 })
    expect(jar.header()).toBe('refresh_token=r1')
  })

  it('is not signed back in by an answer that comes after the sign-out', async () => {
    const { jar, send } = setUp([[200, 'token=late; Path=/']])
    const late = send(get())
    jar.clear()
    await late
    expect(jar.header()).toBe('')
  })
})

describe('sendAgain', () => {
  const NOW = [0, 0]

  it('sends again what got no answer', async () => {
    const call = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new ApiError(0))
      .mockRejectedValueOnce(new ApiError(502))
      .mockResolvedValue('saved')
    await expect(sendAgain(call, NOW)).resolves.toBe('saved')
    expect(call).toHaveBeenCalledTimes(3)
  })

  it('stops after the last wait', async () => {
    const call = vi.fn(() => Promise.reject(new ApiError(0)))
    await expect(sendAgain(call, NOW)).rejects.toMatchObject({ status: 0 })
    expect(call).toHaveBeenCalledTimes(3)
  })

  it('never sends again what was refused', async () => {
    const call = vi.fn(() => Promise.reject(new ApiError(400)))
    await expect(sendAgain(call, NOW)).rejects.toMatchObject({ status: 400 })
    expect(call).toHaveBeenCalledTimes(1)
  })
})

describe('saveFailure', () => {
  it.each([
    [new ApiError(0), 'Capi ne répond pas, réessaie'],
    [new ApiError(503), 'Capi ne répond pas, réessaie'],
    [
      new ApiError(423),
      'Données verrouillées : ouvre-les dans Menu › Réglages',
    ],
    [new ApiError(400), 'Pas enregistré (erreur 400)'],
    [new TypeError('bug'), 'Pas enregistré, réessaie'],
  ])('says %s', (error, text) => expect(saveFailure(error)).toBe(text))
})

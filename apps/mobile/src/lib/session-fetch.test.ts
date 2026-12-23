import { afterEach, describe, expect, it, vi } from 'vitest'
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

afterEach(() => vi.useRealTimers())

describe('createSessionFetch', () => {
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
    })
    expect((await send(post('/api/auth/login'))).status).toBe(401)
    expect((await send(post('/api/auth/second-factor/verify'))).status).toBe(
      401,
    )
    expect(calls).toHaveLength(2)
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
      'Données verrouillées : reconnecte-toi avec ton mot de passe',
    ],
    [new ApiError(400), 'Pas enregistré (erreur 400)'],
    [new TypeError('bug'), 'Pas enregistré, réessaie'],
  ])('says %s', (error, text) => expect(saveFailure(error)).toBe(text))
})

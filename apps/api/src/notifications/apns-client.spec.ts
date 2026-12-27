import { createServer, type Http2Server } from 'node:http2'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type ApnsRequest, postOverHttp2 } from './apns-client'

/**
 * The request Capi sends to Apple's push service (#1501), against a local
 * HTTP/2 server standing in for it. Synthetic values only.
 */
describe('postOverHttp2', () => {
  let server: Http2Server
  let origin: string
  const seen: { headers: Record<string, unknown>; body: string }[] = []

  beforeAll(async () => {
    server = createServer()
    server.on('stream', (stream, headers) => {
      let body = ''
      stream.setEncoding('utf8')
      stream.on('data', (chunk: string) => (body += chunk))
      stream.on('end', () => {
        seen.push({ headers: { ...headers }, body })
        const gone = String(headers[':path']).endsWith('/gone')
        stream.respond({ ':status': gone ? 410 : 200 })
        stream.end(gone ? '{"reason":"Unregistered","timestamp":1}' : '')
      })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve))
  })

  const request: ApnsRequest = {
    environment: 'production',
    token: 'a'.repeat(64),
    authorization: 'bearer jeton.fictif.signature',
    topic: 'app.capi.fictive',
    expiresAt: 1_800_000_000,
    body: '{"aps":{"alert":{"title":"Essai"}},"url":"/settings"}',
  }

  it('posts the notification the way Apple asks', async () => {
    expect(await postOverHttp2(origin, request)).toEqual({ status: 200 })
    expect(seen.at(-1)).toMatchObject({
      headers: {
        ':method': 'POST',
        ':path': `/3/device/${'a'.repeat(64)}`,
        authorization: 'bearer jeton.fictif.signature',
        'apns-topic': 'app.capi.fictive',
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'apns-expiration': '1800000000',
      },
      body: request.body,
    })
  })

  it('reads the status and the reason of a refusal', async () => {
    expect(await postOverHttp2(origin, { ...request, token: 'gone' })).toEqual({
      status: 410,
      reason: 'Unregistered',
    })
  })

  it('fails when the service cannot be reached', async () => {
    await expect(postOverHttp2('http://127.0.0.1:1', request)).rejects.toThrow()
  })
})

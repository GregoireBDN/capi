import { createPrivateKey, sign, type KeyObject } from 'node:crypto'
import { connect } from 'node:http2'
import type { NativePushEnvironment } from './notifications.schema'
import { APNS_HOSTS } from './push-services'

/** The key Capi signs its requests to Apple's push service with (#1501). */
export interface ApnsKey {
  keyId: string
  teamId: string
  /** The `.p8` file's text. */
  privateKey: string
  /** The app's bundle id. */
  topic: string
}

/** One notification on its way to one phone. */
export interface ApnsRequest {
  environment: NativePushEnvironment
  /** The device token, hexadecimal. */
  token: string
  /** `bearer <provider token>`. */
  authorization: string
  topic: string
  /** When Apple stops trying, in seconds since 1970. */
  expiresAt: number
  body: string
}

/** Apple's answer: the HTTP status and, on a refusal, its reason. */
export interface ApnsResponse {
  status: number
  reason?: string
}

/** Sends one request to Apple; over HTTP/2 by default, a fake in specs. */
export type ApnsSender = (request: ApnsRequest) => Promise<ApnsResponse>

/** Apple refuses a token older than an hour, and one renewed too often. */
const TOKEN_LIFETIME_MS = 50 * 60 * 1000

/**
 * The provider token Apple asks for with each request: a JWT (ES256) of
 * the team and the time, signed with the key, kept for fifty minutes.
 */
export class ApnsProviderToken {
  private signingKey: KeyObject | null = null
  private current: { token: string; madeAt: number } | null = null

  constructor(private readonly key: ApnsKey) {}

  /** The token to send at `now`, signed again when the last one is old. */
  at(now: number): string {
    if (this.current && now - this.current.madeAt < TOKEN_LIFETIME_MS) {
      return this.current.token
    }
    this.signingKey ??= createPrivateKey(this.key.privateKey)
    const part = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url')
    const head = part({ alg: 'ES256', kid: this.key.keyId })
    const claims = part({ iss: this.key.teamId, iat: Math.floor(now / 1000) })
    const signature = sign('sha256', Buffer.from(`${head}.${claims}`), {
      key: this.signingKey,
      dsaEncoding: 'ieee-p1363',
    }).toString('base64url')
    this.current = { token: `${head}.${claims}.${signature}`, madeAt: now }
    return this.current.token
  }

  /** Apple said the token is no longer good: sign a new one next time. */
  forget(): void {
    this.current = null
  }
}

const TIMEOUT_MS = 10_000

/**
 * One request to Apple's push service over HTTP/2, on a connection of its
 * own. Only ever Apple's two hosts, and the token is hexadecimal (checked
 * by the database), so nothing a user typed chooses the address.
 */
export const sendToApple: ApnsSender = (request) =>
  postOverHttp2(`https://${APNS_HOSTS[request.environment]}`, request)

/** The request itself, to `origin` (Apple's host; a local server in specs). */
export function postOverHttp2(
  origin: string,
  request: ApnsRequest,
): Promise<ApnsResponse> {
  return new Promise((resolve, reject) => {
    const session = connect(origin)
    const fail = (error: Error) => {
      session.destroy()
      reject(error)
    }
    session.on('error', fail)
    session.setTimeout(TIMEOUT_MS, () => fail(new Error('timeout')))
    const stream = session.request({
      ':method': 'POST',
      ':path': `/3/device/${request.token}`,
      authorization: request.authorization,
      'apns-topic': request.topic,
      'apns-push-type': 'alert',
      'apns-priority': '10',
      'apns-expiration': String(request.expiresAt),
      'content-type': 'application/json',
    })
    let status = 0
    let text = ''
    stream.setEncoding('utf8')
    stream.on('response', (headers) => {
      status = Number(headers[':status'] ?? 0)
    })
    stream.on('data', (chunk: string) => {
      if (text.length < 1000) text += chunk
    })
    stream.on('error', fail)
    stream.on('end', () => {
      session.close()
      resolve({ status, ...refusal(text) })
    })
    stream.end(request.body)
  })
}

/** The reason of Apple's refusal, when its answer names one. */
function refusal(text: string): { reason?: string } {
  try {
    const { reason } = JSON.parse(text) as { reason?: unknown }
    return typeof reason === 'string' && /^[A-Za-z]{1,60}$/.test(reason)
      ? { reason }
      : {}
  } catch {
    return {}
  }
}

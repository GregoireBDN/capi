import { createPrivateKey, type KeyObject, sign } from 'node:crypto'
import type { z } from 'zod'
import { SECOND_MS } from '#/common/durations'
import {
  BankConnectorError,
  type BankConnectorFailure,
} from '../bank-connector'
import { errorAnswer } from './enable-banking.schemas'

const API_URL = 'https://api.enablebanking.com'
/** A bank can be slow to answer through the provider. */
const TIMEOUT_MS = 60 * SECOND_MS
/** Each request carries its own short-lived token. */
const TOKEN_SECONDS = 300

export interface EnableBankingApp {
  /** The application's id, also the name of its key file. */
  applicationId: string
  /** Its private key (PEM): a secret, never logged. */
  privateKey: string
}

interface ApiRequest {
  method: 'GET' | 'POST' | 'DELETE'
  path: string
  body?: object
}

/** Enable Banking's error codes that say more than their HTTP status. */
const REASONS: Record<string, BankConnectorFailure> = {
  EXPIRED_SESSION: 'consent_ended',
  CLOSED_SESSION: 'consent_ended',
  REVOKED_SESSION: 'consent_ended',
  ASPSP_RATE_LIMIT_EXCEEDED: 'rate_limited',
  ASPSP_ERROR: 'unavailable',
  ASPSP_TIMEOUT: 'unavailable',
}

/** Signed calls to Enable Banking's API. Never logs, never echoes a body. */
export class EnableBankingClient {
  private readonly key: KeyObject

  constructor(
    private readonly app: EnableBankingApp,
    private readonly fetchFn: typeof fetch,
  ) {
    this.key = readKey(app.privateKey)
  }

  /** The answer, checked against `schema`. */
  async call<T>(request: ApiRequest, schema: z.ZodType<T>): Promise<T> {
    const response = await this.send(request)
    const parsed = schema.safeParse(await jsonOf(response))
    if (!parsed.success) {
      // The field only: Zod's message could quote what the bank sent.
      const field = parsed.error.issues[0].path.join('.')
      throw new BankConnectorError('unavailable', `UNEXPECTED_ANSWER ${field}`)
    }
    return parsed.data
  }

  /** A call whose answer is not read. */
  async send({ method, path, body }: ApiRequest): Promise<Response> {
    let response: Response
    try {
      response = await this.fetchFn(`${API_URL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.token()}`,
          ...(body ? { 'content-type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      throw new BankConnectorError('unavailable')
    }
    if (!response.ok) throw await failureOf(response)
    return response
  }

  private token(): string {
    const now = Math.floor(Date.now() / SECOND_MS)
    const unsigned = [
      { typ: 'JWT', alg: 'RS256', kid: this.app.applicationId },
      {
        iss: 'enablebanking.com',
        aud: 'api.enablebanking.com',
        iat: now,
        exp: now + TOKEN_SECONDS,
      },
    ]
      .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
      .join('.')
    const signature = sign('RSA-SHA256', Buffer.from(unsigned), this.key)
    return `${unsigned}.${signature.toString('base64url')}`
  }
}

function readKey(pem: string): KeyObject {
  try {
    const key = createPrivateKey(pem)
    if (key.asymmetricKeyType === 'rsa') return key
  } catch {
    // Node's message is about the PEM: a fixed one instead.
  }
  throw new BankConnectorError('refused', 'INVALID_KEY')
}

async function jsonOf(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return null
  }
}

async function failureOf(response: Response): Promise<BankConnectorError> {
  const parsed = errorAnswer.safeParse(await jsonOf(response))
  const code = parsed.success ? parsed.data.error : null
  const known = code ? REASONS[code] : undefined
  return new BankConnectorError(
    known ?? reasonOfStatus(response.status),
    code ?? `HTTP_${response.status}`,
  )
}

function reasonOfStatus(status: number): BankConnectorFailure {
  if (status === 429) return 'rate_limited'
  return status === 408 || status >= 500 ? 'unavailable' : 'refused'
}

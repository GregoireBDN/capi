import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  APPLE_ISSUER,
  AppleClientSecret,
  applePrivateKey,
  oidcProvidersFromEnv,
} from './providers'

/** Synthetic keys only: a fresh P-256 key stands for Apple's `.p8` file. */
const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const PEM = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()

const APPLE_ENV = {
  APPLE_CLIENT_ID: 'cloud.capi.test',
  APPLE_TEAM_ID: 'TEAM000001',
  APPLE_KEY_ID: 'KEY0000001',
  APPLE_PRIVATE_KEY: PEM.replace(/\n/g, '\\n'),
}

function decode(token: string) {
  const [header, payload, signature] = token.split('.') as [
    string,
    string,
    string,
  ]
  return {
    header: JSON.parse(Buffer.from(header, 'base64url').toString()),
    payload: JSON.parse(Buffer.from(payload, 'base64url').toString()),
    valid: verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key: createPublicKey(privateKey), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    ),
  }
}

describe('Apple client secret (#897)', () => {
  const secret = () =>
    new AppleClientSecret({
      clientId: 'cloud.capi.test',
      teamId: 'TEAM000001',
      keyId: 'KEY0000001',
      key: privateKey,
    })

  it('is an ES256 JWT by the team, about the Services ID, for Apple', () => {
    const now = Date.UTC(2026, 11, 11)
    const { header, payload, valid } = decode(secret().get(now))
    expect(valid).toBe(true)
    expect(header).toEqual({ alg: 'ES256', kid: 'KEY0000001' })
    expect(payload).toEqual({
      iss: 'TEAM000001',
      sub: 'cloud.capi.test',
      aud: APPLE_ISSUER,
      iat: now / 1000,
      exp: now / 1000 + 24 * 3600,
    })
  })

  it('is kept while fresh and signed again an hour before it ends', () => {
    const one = secret()
    const now = Date.UTC(2026, 11, 11)
    const first = one.get(now)
    expect(one.get(now + 22 * 3600 * 1000)).toBe(first)
    const renewed = one.get(now + 23 * 3600 * 1000 + 1000)
    expect(renewed).not.toBe(first)
    expect(decode(renewed).payload.exp).toBeGreaterThan(
      decode(first).payload.exp,
    )
  })

  it('reads the key as PEM with \\n, as PEM, or as the file in base64', () => {
    for (const value of [
      APPLE_ENV.APPLE_PRIVATE_KEY,
      PEM,
      Buffer.from(PEM).toString('base64'),
    ])
      expect(applePrivateKey(value).asymmetricKeyType).toBe('ec')
  })

  it('refuses a key that is not Apple’s kind', () => {
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ format: 'pem', type: 'pkcs8' })
      .toString()
    expect(() => applePrivateKey(rsa)).toThrow(/EC/)
  })
})

describe('providers from the environment', () => {
  it('turns Apple on with its four values only', () => {
    expect(oidcProvidersFromEnv(APPLE_ENV).apple?.issuers).toEqual([
      APPLE_ISSUER,
    ])
    expect(
      oidcProvidersFromEnv({ ...APPLE_ENV, APPLE_KEY_ID: undefined }).apple,
    ).toBeUndefined()
  })

  it('turns Microsoft on by its env only, personal accounts by default', () => {
    expect(oidcProvidersFromEnv({}).microsoft).toBeUndefined()
    const microsoft = oidcProvidersFromEnv({
      MICROSOFT_CLIENT_ID: 'id',
      MICROSOFT_CLIENT_SECRET: 'secret',
    }).microsoft!
    expect(microsoft.issuers).toEqual([
      'https://login.microsoftonline.com/9188040d-6c67-4c5b-b112-36a304b66dad/v2.0',
    ])
    expect(microsoft.tokenEndpoint).toBe(
      'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
    )
  })
})

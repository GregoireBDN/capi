import { describe, expect, it } from 'vitest'
import { ConfigError, loadConfig } from './config.js'
import { TEST_TOKEN } from './test/mock-api.js'

describe('loadConfig', () => {
  it('reads the API URL and token, dropping a trailing slash or /api', () => {
    expect(
      loadConfig({
        CAPI_API_URL: 'http://localhost:4000/',
        CAPI_API_TOKEN: TEST_TOKEN,
      }),
    ).toEqual({ apiUrl: 'http://localhost:4000', token: TEST_TOKEN })
    expect(
      loadConfig({
        CAPI_API_URL: 'https://app.example.test/api',
        CAPI_API_TOKEN: TEST_TOKEN,
      }).apiUrl,
    ).toBe('https://app.example.test')
  })

  it.each([
    [{ CAPI_API_TOKEN: TEST_TOKEN }, /CAPI_API_URL is not set/],
    [{ CAPI_API_URL: 'http://localhost:4000' }, /CAPI_API_TOKEN is not set/],
    [{ CAPI_API_URL: 'ftp://x', CAPI_API_TOKEN: TEST_TOKEN }, /http\(s\)/],
    [
      { CAPI_API_URL: 'not a url', CAPI_API_TOKEN: TEST_TOKEN },
      /not a valid URL/,
    ],
    [
      {
        CAPI_API_URL: 'http://localhost:4000',
        CAPI_API_TOKEN: 'secret',
      },
      /not a personal/,
    ],
  ])('rejects a bad configuration', (env, message) => {
    expect(() => loadConfig(env)).toThrow(ConfigError)
    expect(() => loadConfig(env)).toThrow(message)
  })

  it.each([
    'http://capi.example.com',
    'http://capi.example.com:4000/api',
    'http://8.8.8.8',
    'http://100.128.0.1',
    'http://[2001:db8::1]',
    'http://localhost.example.com',
  ])(
    'refuses plain http to %s, which is neither local nor on the tailnet (#837)',
    (url) => {
      const env = { CAPI_API_URL: url, CAPI_API_TOKEN: TEST_TOKEN }
      expect(() => loadConfig(env)).toThrow(ConfigError)
      expect(() => loadConfig(env)).toThrow(/must use https/)
    },
  )

  it.each([
    'http://localhost:4000',
    'http://app.localhost:3000',
    'http://127.0.0.1:4000',
    'http://127.1.2.3',
    'http://[::1]:4000',
    'http://100.101.102.103',
    'http://[fd7a:115c:a1e0::1]',
    'http://capi.tail1234.ts.net',
    'http://api:4000',
    'https://capi.example.com',
  ])('accepts %s (#837)', (url) => {
    expect(
      loadConfig({ CAPI_API_URL: url, CAPI_API_TOKEN: TEST_TOKEN }).apiUrl,
    ).toBe(new URL(url).origin)
  })

  it('still reads FINANCES_API_URL and FINANCES_API_TOKEN, the names before #464', () => {
    expect(
      loadConfig({
        FINANCES_API_URL: 'http://localhost:4000',
        FINANCES_API_TOKEN: TEST_TOKEN,
      }),
    ).toEqual({ apiUrl: 'http://localhost:4000', token: TEST_TOKEN })
  })

  it('prefers the CAPI_ names when both are set', () => {
    expect(
      loadConfig({
        CAPI_API_URL: 'http://localhost:4000',
        FINANCES_API_URL: 'http://old.example.test',
        CAPI_API_TOKEN: TEST_TOKEN,
        FINANCES_API_TOKEN: 'fin_pat_old',
      }),
    ).toEqual({ apiUrl: 'http://localhost:4000', token: TEST_TOKEN })
  })

  it('never echoes the token in its errors', () => {
    const token = 'fin_pat_short'
    expect(() =>
      loadConfig({
        CAPI_API_URL: 'http://localhost:4000',
        CAPI_API_TOKEN: token,
      }),
    ).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(token) }),
    )
  })
})

import { describe, expect, it } from 'vitest'
import { createCookieJar } from './cookie-jar'

const NOW = Date.parse('2026-12-23T12:00:00Z')

function setUp(kept: string | null = null) {
  const store = { kept, now: NOW }
  const jar = createCookieJar(
    {
      read: () => store.kept,
      write: (value) => {
        store.kept = value
      },
    },
    () => store.now,
  )
  return { jar, store }
}

/** What the API answers to a sign-in, joined as iOS does. */
const SIGN_IN = [
  'data_key=k1; Max-Age=7776000; Path=/; HttpOnly; SameSite=Lax',
  'refresh_token=; Max-Age=0; Path=/api/auth; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly',
  'token=a.b-c_d; Max-Age=900; Path=/; HttpOnly; SameSite=Lax',
  'refresh_token=r1=; Max-Age=2592000; Path=/; HttpOnly; SameSite=Lax',
].join(', ')

describe('createCookieJar', () => {
  it('sends back what a sign-in set', () => {
    const { jar } = setUp()
    jar.keep(SIGN_IN, jar.session())
    expect(jar.header()).toBe('data_key=k1; token=a.b-c_d; refresh_token=r1=')
  })

  it('finds the session again after a restart', () => {
    const { jar, store } = setUp()
    jar.keep(SIGN_IN, jar.session())
    expect(setUp(store.kept).jar.header()).toBe(jar.header())
  })

  it('drops a cookie at its end and one the API clears', () => {
    const { jar, store } = setUp()
    jar.keep(SIGN_IN, jar.session())
    store.now += 901_000
    expect(jar.header()).toBe('data_key=k1; refresh_token=r1=')
    jar.keep(
      'data_key=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      jar.session(),
    )
    expect(jar.header()).toBe('refresh_token=r1=')
  })

  it('keeps nothing after a sign-out, late answers included', () => {
    const { jar, store } = setUp()
    jar.keep(SIGN_IN, jar.session())
    const asked = jar.session()
    jar.clear()
    jar.keep(SIGN_IN, asked)
    expect(jar.header()).toBe('')
    expect(store.kept).toBe('{}')
  })

  it.each([null, '', 'not json'])('starts empty from %j', (kept) => {
    expect(setUp(kept).jar.header()).toBe('')
  })

  it('is left as it was by an answer without cookies', () => {
    const { jar } = setUp()
    jar.keep(SIGN_IN, jar.session())
    jar.keep(null, jar.session())
    expect(jar.header()).toContain('token=a.b-c_d')
  })
})

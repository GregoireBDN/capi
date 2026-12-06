import { argon2idAsync } from '@noble/hashes/argon2'
import { afterAll, describe, expect, it } from 'vitest'
import {
  argon2idInWorker,
  PASSWORD_KDF_MAX_WAITING,
  PASSWORD_KDF_WORKERS,
  PasswordKdfBusyError,
  stopPasswordKdfWorkers,
} from './password-kdf'
import { passwordKey, unwrap } from './user-keys'

/** The production setting, whatever the specs use elsewhere. */
const PRODUCTION_KDF = 'argon2id:m=19456,t=2,p=1'

describe('Argon2id on worker threads (#863)', () => {
  afterAll(stopPasswordKdfWorkers)

  it('opens a data key wrapped before the change (main-thread Argon2id)', async () => {
    // Wrapped with `@noble/hashes` argon2idAsync on the main thread, at the
    // production setting, before #863. Synthetic password, user and key.
    const salt = 'BwcHBwcHBwcHBwcHBwcHBw'
    const wrapped =
      'uk:v1:5kN32vRd2XOXP_8a:V5qTNlTXlE3yQDkG54472kVb06u8yR-4QskmMyamS0wQfGOQgIC69CythjmvqC8q'
    const key = await passwordKey(
      'a synthetic password for #863',
      salt,
      PRODUCTION_KDF,
    )
    const dataKey = unwrap(
      key,
      wrapped,
      '00000000-0000-4000-8000-000000000863',
      'password',
    )
    expect(dataKey.equals(Buffer.alloc(32, 0x2a))).toBe(true)
  }, 30_000)

  it('gives the same key as Argon2id on the main thread', async () => {
    const password = Buffer.from('another synthetic password', 'utf8')
    const salt = Buffer.alloc(16, 3)
    const params = { m: 64, t: 1, p: 1, dkLen: 32 }
    const [inWorker, onMain] = await Promise.all([
      argon2idInWorker(password, salt, params),
      argon2idAsync(password, salt, params),
    ])
    expect(inWorker.equals(Buffer.from(onMain))).toBe(true)
    // The caller's bytes are left as they were.
    expect(password.toString('utf8')).toBe('another synthetic password')
  })

  it('keeps the main thread free while sign-ins derive their keys', async () => {
    let longest = 0
    let last = performance.now()
    const ticker = setInterval(() => {
      const now = performance.now()
      longest = Math.max(longest, now - last)
      last = now
    }, 10)
    try {
      await Promise.all(
        Array.from({ length: 4 }, (_, i) =>
          passwordKey(
            `synthetic ${i}`,
            'AAAAAAAAAAAAAAAAAAAAAA',
            PRODUCTION_KDF,
          ),
        ),
      )
    } finally {
      clearInterval(ticker)
    }
    // On the main thread, each derivation held it ~0.4-1.2 s in one go.
    expect(longest).toBeLessThan(250)
  }, 60_000)

  it('refuses with a 429 past the derivations allowed to wait', async () => {
    const params = { m: 64, t: 1, p: 1, dkLen: 32 }
    const total = PASSWORD_KDF_WORKERS + PASSWORD_KDF_MAX_WAITING + 3
    const results = await Promise.allSettled(
      Array.from({ length: total }, () =>
        argon2idInWorker(Buffer.from('x'), Buffer.alloc(16), params),
      ),
    )
    const refused = results.filter((r) => r.status === 'rejected')
    expect(refused).toHaveLength(3)
    for (const r of refused) {
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(
        PasswordKdfBusyError,
      )
      expect(
        (
          (r as PromiseRejectedResult).reason as PasswordKdfBusyError
        ).getStatus(),
      ).toBe(429)
    }
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(
      total - 3,
    )
  })
})

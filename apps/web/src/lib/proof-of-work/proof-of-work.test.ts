import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { isBreachedPassword } from '@capi/shared/password'
import { isProofOfWorkRequired } from '@capi/shared/proof-of-work'
import { solveProofOfWork } from './solve'

const sha256 = (text: string) => createHash('sha256').update(text).digest('hex')

describe('proof of work (#567)', () => {
  it('finds the number the API hid, and sends it back with the challenge', async () => {
    const salt = 'abc?expires=9999999999'
    const challenge = {
      algorithm: 'SHA-256' as const,
      challenge: sha256(`${salt}1234`),
      maxnumber: 5000,
      salt,
      signature: 'sig',
    }
    const proof = JSON.parse(atob(await solveProofOfWork(challenge)))
    expect(proof).toEqual({ ...challenge, number: 1234, maxnumber: undefined })
  })

  it('reads the API refusals', () => {
    expect(isProofOfWorkRequired({ message: ['Proof of work required'] })).toBe(
      true,
    )
    expect(
      isBreachedPassword({
        message: ['password appears in a list of breached passwords'],
      }),
    ).toBe(true)
    expect(isBreachedPassword(undefined)).toBe(false)
  })
})

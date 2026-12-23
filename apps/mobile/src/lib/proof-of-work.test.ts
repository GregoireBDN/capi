import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { solveProof } from './proof-of-work'

const challengeOf = (number: number, maxnumber: number) => {
  const salt = 'c0ffee?expires=1798000000'
  return {
    algorithm: 'SHA-256',
    challenge: createHash('sha256').update(`${salt}${number}`).digest('hex'),
    maxnumber,
    salt,
    signature: 'signed',
  }
}

describe('solveProof', () => {
  it('finds the number and sends the challenge back with it', async () => {
    const challenge = challengeOf(4_321, 5_000)
    const proof = await solveProof(challenge)
    expect(JSON.parse(atob(proof))).toEqual({
      algorithm: 'SHA-256',
      challenge: challenge.challenge,
      number: 4_321,
      salt: challenge.salt,
      signature: 'signed',
    })
  })

  it('gives up past the largest number', async () => {
    await expect(solveProof(challengeOf(60, 50))).rejects.toThrow('no solution')
  })
})

import { describe, expect, it } from 'vitest'
import {
  PROOF_OF_WORK_TTL_MS,
  ProofOfWorkService,
  solveProofOfWork,
} from './proof-of-work.service'

const decode = (proof: string) =>
  JSON.parse(Buffer.from(proof, 'base64').toString('utf8')) as Record<
    string,
    unknown
  >
const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64')

describe('ProofOfWorkService (#567)', () => {
  it('accepts a solved challenge once', () => {
    const service = new ProofOfWorkService()
    const proof = solveProofOfWork(service.issue())
    expect(service.verify(proof)).toBe(true)
    expect(service.verify(proof)).toBe(false)
  })

  it('refuses nothing, garbage, a wrong number and a forged signature', () => {
    const service = new ProofOfWorkService()
    expect(service.verify(undefined)).toBe(false)
    expect(service.verify('not base64 json')).toBe(false)
    const solved = decode(solveProofOfWork(service.issue()))
    expect(
      service.verify(
        encode({ ...solved, number: (solved.number as number) + 1 }),
      ),
    ).toBe(false)
    expect(
      service.verify(encode({ ...solved, signature: '0'.repeat(64) })),
    ).toBe(false)
  })

  it('refuses a challenge whose expiry was pushed back', () => {
    const proof = solveProofOfWork(new ProofOfWorkService().issue())
    const solved = decode(proof)
    const salt = (solved.salt as string).replace(/\d+$/, '9999999999')
    expect(new ProofOfWorkService().verify(encode({ ...solved, salt }))).toBe(
      false,
    )
  })

  it('refuses an expired challenge', () => {
    const service = new ProofOfWorkService()
    const now = Date.now()
    const proof = solveProofOfWork(service.issue(now))
    expect(service.verify(proof, now + PROOF_OF_WORK_TTL_MS + 1000)).toBe(false)
  })
})

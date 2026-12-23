import { isProofOfWorkRequired } from '@capi/shared/proof-of-work'
import { useRef, useState } from 'react'
import { authControllerProofOfWorkChallenge } from '#/api'
import { solveProof } from '#/lib/proof-of-work'
import { ApiError } from '#/lib/session-fetch'

/** The API takes a proof for 10 minutes: past this, solve another. */
const FRESH_MS = 8 * 60_000

async function newProof(): Promise<string> {
  const { data } = await authControllerProofOfWorkChallenge<true>()
  return solveProof(data)
}

/**
 * A call the API may ask a proof of work for, after a wrong try only (#567):
 * sent without one first, then again with it.
 */
export async function withProof<T>(
  call: (proof?: string) => Promise<T>,
): Promise<T> {
  try {
    return await call()
  } catch (error) {
    if (!(error instanceof ApiError) || !isProofOfWorkRequired(error.body))
      throw error
    return call(await newProof())
  }
}

/**
 * A proof for a form that always needs one: searched while it is filled.
 * `take` gives it once; the next call searches another.
 */
export function useProof(): { take: () => Promise<string> } {
  const start = () => {
    const proof = newProof()
    // A failure is said when the form is sent, not before.
    proof.catch(() => undefined)
    return { proof, since: Date.now() }
  }
  const [first] = useState(start)
  const next = useRef<ReturnType<typeof start> | null>(first)
  return {
    take: () => {
      const ready = next.current
      next.current = null
      return ready && Date.now() - ready.since < FRESH_MS
        ? ready.proof
        : newProof()
    },
  }
}

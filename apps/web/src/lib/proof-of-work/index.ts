import { useCallback, useEffect, useRef } from 'react'
import { authControllerLogin, authControllerProofOfWorkChallenge } from '#/api'
import type { ProofOfWorkChallengeDto } from '#/api'
import { trustedScriptURL } from '#/lib/trusted-types'
import { solveProofOfWork } from './solve'
import workerUrl from './proof-of-work.worker.ts?worker&url'

/**
 * The proof of work of the public auth forms (#567, ADR 0010): a self-hosted
 * anti-bot check, nothing for the person to do. A challenge is fetched when
 * the form appears and solved in a worker while it is filled; the form sends
 * the proof, and a new one starts for the next send.
 */

/** A challenge lives 10 minutes on the API: take a new one before that. */
const FRESH_MS = 8 * 60 * 1000

function solveInWorker(challenge: ProofOfWorkChallengeDto): Promise<string> {
  if (typeof Worker === 'undefined') return solveProofOfWork(challenge)
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      // Built by Vite (`?worker&url`), passed through the Trusted Types
      // policy (#846): `new Worker` refuses a plain string.
      worker = new Worker(trustedScriptURL(workerUrl), { type: 'module' })
    } catch {
      solveProofOfWork(challenge).then(resolve, reject)
      return
    }
    worker.onmessage = (event: MessageEvent<{ proof: string | null }>) => {
      worker.terminate()
      if (event.data.proof) resolve(event.data.proof)
      else reject(new Error('Proof of work: no solution'))
    }
    worker.onerror = () => {
      worker.terminate()
      // A worker that cannot start (old browser, blocked): on the page.
      solveProofOfWork(challenge).then(resolve, reject)
    }
    worker.postMessage(challenge)
  })
}

/** A new challenge, solved: for a form that needs one only now and then. */
export async function newProof(): Promise<string | undefined> {
  try {
    const res = await authControllerProofOfWorkChallenge({
      throwOnError: false,
    })
    if (!res.data) return undefined
    return await solveInWorker(res.data)
  } catch {
    // The API answers 403 « Proof of work required » and the form says so.
    return undefined
  }
}

interface Pending {
  startedAt: number
  promise: Promise<string | undefined>
  proof?: string
}

/**
 * `take()` waits for a solved proof (sign-up, forgotten password, resend);
 * `ready()` gives one only if already solved (sign-in sends it when it has
 * one, and waits only when the API asks, after a failure).
 */
export function useProofOfWork() {
  const pending = useRef<Pending | null>(null)

  const start = useCallback(() => {
    const entry: Pending = { startedAt: Date.now(), promise: newProof() }
    entry.promise.then((proof) => {
      entry.proof = proof
    })
    pending.current = entry
    return entry
  }, [])

  const current = useCallback(() => {
    const entry = pending.current
    if (!entry || Date.now() - entry.startedAt > FRESH_MS) return start()
    return entry
  }, [start])

  useEffect(() => {
    start()
  }, [start])

  const take = useCallback(async () => {
    const proof = await current().promise
    start()
    return proof
  }, [current, start])

  const ready = useCallback(() => {
    const entry = current()
    if (!entry.proof) return undefined
    start()
    return entry.proof
  }, [current, start])

  return { take, ready }
}

const apiMessage = (error: unknown) => JSON.stringify(error ?? '')

/** The API refused the form for want of a valid proof of work. */
export const isProofOfWorkRequired = (error: unknown) =>
  apiMessage(error).includes('Proof of work required')

/** The new password is in the API's list of leaked ones. */
export const isBreachedPassword = (error: unknown) =>
  apiMessage(error).includes('list of breached passwords')

/** Shown under the password field (#567, the owner's mockup). */
export const BREACHED_PASSWORD_LABEL = 'Trop connu, déjà fuité ailleurs'

/**
 * A password sign-in (#567): sent with the proof already solved, if any; the
 * API asks for one only after a failure for that email or address, and then
 * the sign-in is sent again once one is solved.
 */
export async function signInWithProof(
  body: { email: string; password: string },
  proof?: string,
) {
  const first = await authControllerLogin({
    body: { ...body, proof },
    throwOnError: false,
  })
  if (first.response?.status !== 403 || !isProofOfWorkRequired(first.error))
    return first
  return authControllerLogin({
    body: { ...body, proof: await newProof() },
    throwOnError: false,
  })
}

/** The check could not be solved or arrived too late: try again. */
export const PROOF_FAILED_MESSAGE =
  'Vérification anti-robot échouée. Réessayez.'

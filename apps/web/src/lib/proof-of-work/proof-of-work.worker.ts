/// <reference lib="webworker" />
import type { ProofOfWorkChallengeDto } from '#/api'
import { solveProofOfWork } from './solve'

/** Solves one challenge off the page's thread (#567), then answers. */
self.onmessage = async (event: MessageEvent<ProofOfWorkChallengeDto>) => {
  try {
    self.postMessage({ proof: await solveProofOfWork(event.data) })
  } catch {
    self.postMessage({ proof: null })
  }
}

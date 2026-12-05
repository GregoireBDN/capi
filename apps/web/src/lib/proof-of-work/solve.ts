import type { ProofOfWorkChallengeDto } from '#/api'

/** How many hashes run at once: Web Crypto is asynchronous. */
const BATCH = 500

const hex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

/**
 * Finds the number whose SHA-256 with the salt is the challenge (#567), and
 * returns the proof the API expects: base64 JSON. About 75,000 hashes on
 * average; run it in the worker (`proof-of-work.worker.ts`), not on the page.
 */
export async function solveProofOfWork(
  challenge: ProofOfWorkChallengeDto,
): Promise<string> {
  const encoder = new TextEncoder()
  for (let start = 0; start <= challenge.maxnumber; start += BATCH) {
    const end = Math.min(start + BATCH - 1, challenge.maxnumber)
    const hashes = await Promise.all(
      Array.from({ length: end - start + 1 }, (_, i) =>
        crypto.subtle.digest(
          'SHA-256',
          encoder.encode(`${challenge.salt}${start + i}`),
        ),
      ),
    )
    const found = hashes.findIndex((hash) => hex(hash) === challenge.challenge)
    if (found >= 0) {
      return btoa(
        JSON.stringify({
          algorithm: challenge.algorithm,
          challenge: challenge.challenge,
          number: start + found,
          salt: challenge.salt,
          signature: challenge.signature,
        }),
      )
    }
  }
  throw new Error('Proof of work: no solution')
}

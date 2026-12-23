import { proofText } from '@capi/shared/proof-of-work'
import type { ProofOfWorkChallenge } from '@capi/shared/proof-of-work'
import { sha256 } from '@noble/hashes/sha2'
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils'

/** How long the search holds the screen before letting it breathe. */
const SLICE_MS = 12
const CHECK_EVERY = 16

const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/**
 * Finds the challenge's number (#567), about 75,000 hashes on average. The
 * phone has no worker to do it in: it searches by short slices, so typing
 * and scrolling go on.
 */
export async function solveProof(
  challenge: ProofOfWorkChallenge,
): Promise<string> {
  const salted = sha256.create().update(utf8ToBytes(challenge.salt))
  let since = Date.now()
  for (let number = 0; number <= challenge.maxnumber; number++) {
    const hash = salted
      .clone()
      .update(utf8ToBytes(String(number)))
      .digest()
    if (bytesToHex(hash) === challenge.challenge)
      return btoa(proofText(challenge, number))
    if (number % CHECK_EVERY === 0 && Date.now() - since > SLICE_MS) {
      await breathe()
      since = Date.now()
    }
  }
  throw new Error('Proof of work: no solution')
}

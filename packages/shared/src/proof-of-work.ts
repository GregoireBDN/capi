/**
 * The anti-bot check of the public forms (#567): find the number whose
 * SHA-256 with the salt is the challenge. Each app hashes its own way; what
 * it sends back is written here.
 */
export interface ProofOfWorkChallenge {
  algorithm: string
  challenge: string
  salt: string
  signature: string
  maxnumber: number
}

/** The proof the API expects, before its base64: the challenge and its number. */
export function proofText(
  { algorithm, challenge, salt, signature }: ProofOfWorkChallenge,
  number: number,
): string {
  return JSON.stringify({ algorithm, challenge, number, salt, signature })
}

/** The API refused the form for want of a valid proof of work. */
export const isProofOfWorkRequired = (error: unknown) =>
  JSON.stringify(error ?? '').includes('Proof of work required')

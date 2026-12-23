/** Google said who is there; the password now opens the data. */
export interface GoogleStep {
  step: string
  verifier: string
}

export const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

/** What the address the API sent back to says. */
export function googleAnswer(
  address: string,
  verifier: string,
): GoogleStep | 'unknown' | 'failed' {
  const step = /[?&]etape=([\w.-]+)/.exec(address)?.[1]
  if (step) return { step, verifier }
  return /[?&]google=inconnu\b/.test(address) ? 'unknown' : 'failed'
}

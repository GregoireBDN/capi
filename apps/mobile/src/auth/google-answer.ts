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

/** Why Réglages › Sécurité › Google did not link, by the API's status. */
export function googleLinkFailure(status: number | null): string {
  if (status === 409) return 'Ce compte Google est déjà lié à un autre compte'
  if (status === 400) return 'L’étape a expiré, recommence'
  if (status === 403) return 'Ce compte ne se lie pas à Google'
  return 'Google n’a pas été lié, réessaie'
}

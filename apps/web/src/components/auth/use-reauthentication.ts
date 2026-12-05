import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { signInWithProof } from '#/lib/proof-of-work'
import { passkeysQuery } from '#/components/passkeys/queries'
import { isRateLimited, rateLimitMessage } from '#/lib/api-errors'
import { passkeysSupported, signInWithPasskey } from '#/lib/passkeys'

/**
 * Proving who one is again (password, or one of one's passkeys) before an
 * action that hands over or destroys the account: the API wants a sign-in
 * within the last five minutes (`needsReauth`). Either way a new session
 * replaces the current one. Shared by `ReauthSheet` and the account deletion
 * steps (`DeleteAccountSteps`).
 */
export function useReauthentication({
  email,
  enabled,
}: {
  email: string
  /** Loads the passkeys only while the step is shown. */
  enabled: boolean
}) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<'password' | 'passkey' | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  /** The second step after the password (#566), shown by the caller. */
  const [challenge, setChallenge] = useState<SecondFactorChallengeDto | null>(
    null,
  )
  const [supported, setSupported] = useState(false)
  // The passkey choice only when the account has one this browser can use.
  const passkeys = useQuery({ ...passkeysQuery, enabled: enabled && supported })
  const canUsePasskey = supported && (passkeys.data?.length ?? 0) > 0

  // WebAuthn is only known in the browser (not during SSR).
  useEffect(() => setSupported(passkeysSupported()), [])

  function reset() {
    setPassword('')
    setError(null)
    setPending(null)
    setConfirmed(false)
    setChallenge(null)
  }

  async function confirmWithPassword(event?: React.FormEvent) {
    event?.preventDefault()
    if (!password) {
      setError('Saisissez votre mot de passe.')
      return
    }
    setError(null)
    setPending('password')
    // A proof of work only if the API asks, after a failure (#567).
    const res = await signInWithProof({ email, password }).catch(() => null)
    setPending(null)
    if (!res?.response) {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.')
    } else if (isRateLimited(res.response)) {
      setError(rateLimitMessage(res.response))
    } else if (res.error) {
      setError('Mot de passe incorrect.')
    } else if (res.data?.secondFactor) {
      setChallenge(res.data.secondFactor)
    } else {
      setConfirmed(true)
    }
  }

  async function confirmWithPasskey() {
    setError(null)
    setPending('passkey')
    const result = await signInWithPasskey()
    setPending(null)
    if (result.status === 'ok') setConfirmed(true)
    else if (result.status === 'error') setError(result.message)
  }

  return {
    password,
    setPassword,
    error,
    pending,
    confirmed,
    canUsePasskey,
    challenge,
    /** The second step succeeded: the session is new. */
    secondStepDone: () => setConfirmed(true),
    /** The second step expired: back to the password. */
    secondStepExpired: () => {
      setChallenge(null)
      setError('Reconnectez-vous : l’étape a expiré.')
    },
    /** Whether the passkeys are still being listed (Face ID not known yet). */
    checkingPasskeys: supported && passkeys.isPending && enabled,
    reset,
    confirmWithPassword,
    confirmWithPasskey,
  }
}

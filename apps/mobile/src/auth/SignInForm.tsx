import { adminElsewhere } from '@capi/shared/admin-site'
import type { AdminElsewhere } from '@capi/shared/admin-site'
import { useQuery } from '@tanstack/react-query'
import { KeyRound, Mail, UserRound } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { Platform } from 'react-native'
import type { TextInputInstance } from 'react-native'
import { authControllerLogin } from '#/api'
import type { SecondFactorChallengeDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { providersQuery } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'
import { SERVER } from '#/nav/ServerStrip'
import { Button } from '#/ui/Button'
import { TextField } from '#/ui/TextField'
import { Failure } from './AuthFrame'
import { askGoogle } from './google'
import type { GoogleStep } from './google-answer'
import { GOOGLE_SIGNS_IN } from './google-offer'
import { GoogleButton } from './GoogleButton'
import { withProof } from './proof'
import { useAttempt } from './use-attempt'

const DEMO = { email: 'usertest@finances.test', password: 'usertest' }

const GOOGLE_FAILURES = {
  unknown: 'Ce compte Google n’est lié à aucun compte Capi',
  failed: 'Connexion Google interrompue, réessaie',
}

/** The email and the password, Google (`GOOGLE_SIGNS_IN`), and the demo account off production. */
export function SignInForm({
  expired,
  onSignedIn,
  onSecondStep,
  onGoogle,
  onAdmin,
}: {
  /** The step after this one took too long. */
  expired: boolean
  onSignedIn: () => Promise<void>
  onSecondStep: (challenge: SecondFactorChallengeDto) => void
  onGoogle: (step: GoogleStep) => void
  /** The admin account: it opens on its own site (#1764). */
  onAdmin: (refusal: AdminElsewhere) => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const next = useRef<TextInputInstance>(null)
  const { busy, failure, setFailure, run } = useAttempt()
  const providers = useQuery(providersQuery).data?.providers ?? []

  const signIn = (typed: { email: string; password: string }) =>
    run(
      async () => {
        const { data } = await withProof((proof) =>
          authControllerLogin<true>({ body: { ...typed, proof } }),
        )
        if (data.secondFactor) return onSecondStep(data.secondFactor)
        await onSignedIn()
      },
      'Email ou mot de passe incorrect',
      (error) => {
        const admin = error instanceof ApiError && adminElsewhere(error.body)
        if (!admin) return false
        onAdmin(admin)
        return true
      },
    )

  const google = () =>
    run(async () => {
      haptic.open()
      const answer = await askGoogle()
      if (typeof answer === 'object') onGoogle(answer)
      else if (answer !== 'cancelled') setFailure(GOOGLE_FAILURES[answer])
    }, GOOGLE_FAILURES.failed)

  const submit = () => void signIn({ email: email.trim(), password })
  return (
    <>
      <TextField
        icon={Mail}
        label="Email"
        value={email}
        onChange={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="username"
        textContentType="username"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => next.current?.focus()}
      />
      <TextField
        ref={next}
        icon={KeyRound}
        label="Mot de passe"
        secret
        value={password}
        onChange={setPassword}
        autoCapitalize="none"
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => {
          if (email && password) submit()
        }}
      />
      <Failure>
        {failure ?? (expired && !busy ? 'L’étape a expiré, recommence' : null)}
      </Failure>
      <Button
        label="Se connecter"
        busy={busy}
        disabled={!email.trim() || !password}
        onPress={submit}
      />
      {/* The browser build has no way back from Google's page. */}
      {GOOGLE_SIGNS_IN &&
        Platform.OS !== 'web' &&
        providers.includes('google') && (
          <GoogleButton onPress={() => void google()} disabled={busy} />
        )}
      {SERVER && (
        <Button
          kind="quiet"
          icon={UserRound}
          label="Compte démo"
          disabled={busy}
          onPress={() => void signIn(DEMO)}
        />
      )}
    </>
  )
}

import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
  newPasswordProblem,
  PASSWORD_MIN_LENGTH,
} from '@capi/shared/password'
import { HAVE_ACCOUNT, signUpRefused } from '@capi/shared/sign-up-refusal'
import { router } from 'expo-router'
import { KeyRound, Mail } from 'lucide-react-native'
import { useState } from 'react'
import { useTheme } from '#/lib/theme'
import { invitationSignUpControllerAccept } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'
import { ApiError } from '#/lib/session-fetch'
import { Button } from '#/ui/Button'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { Failure } from './AuthFrame'
import { useAttempt } from './use-attempt'

/** A typo caught before the trip: the API has the last word. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * The invited friend's account (#546), the owner's « Juste le mot de passe »
 * (2027-01-01, #1893), as on the web: one field to fill. The email is only
 * shown when the invitation was sent to it; from a link the owner shared
 * (#1693), the friend types their own. The name is the invitation's. The API
 * signs in at once, also when the same sign-up is sent again after a lost
 * answer (#1916).
 */
export function SignUpForm({
  code,
  invitation,
  onSignedUp,
}: {
  code: string
  invitation: InvitationPreviewDto
  onSignedUp: () => Promise<void>
}) {
  const theme = useTheme()
  const ownEmail = invitation.email === null
  const [email, setEmail] = useState(invitation.email ?? '')
  const [emailRefused, setEmailRefused] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [refused, setRefused] = useState<string | null>(null)
  const [linkRefused, setLinkRefused] = useState(false)
  const { busy, failure, run } = useAttempt()

  const create = () => {
    const problem = newPasswordProblem(password)
    const typo = !EMAIL.test(email.trim())
    setRefused(problem)
    setEmailRefused(typo ? 'Email invalide' : null)
    if (problem || typo) return
    setLinkRefused(false)
    void run(
      async () => {
        await invitationSignUpControllerAccept<true>({
          body: {
            code,
            name: invitation.name,
            email: ownEmail ? email.trim() : undefined,
            password,
          },
        })
        await onSignedUp()
      },
      signUpRefused(ownEmail),
      (error) => {
        if (!(error instanceof ApiError)) return false
        if (!isBreachedPassword(error.body)) {
          setLinkRefused(error.status === 400)
          return false
        }
        setRefused(BREACHED_PASSWORD_LABEL)
        return true
      },
    )
  }
  return (
    <>
      {ownEmail ? (
        <TextField
          icon={Mail}
          label="Email"
          value={email}
          onChange={(typed) => {
            setEmail(typed)
            setEmailRefused(null)
          }}
          error={emailRefused}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
        />
      ) : (
        // A field nobody types in, so the iPhone knows whose password it keeps.
        <TextInput
          accessibilityLabel="Email"
          value={email}
          editable={false}
          textContentType="username"
          autoComplete="email"
          maxFontSizeMultiplier={LARGEST_TEXT}
          style={{
            textAlign: 'center',
            fontSize: 16,
            fontFamily: face(400),
            color: theme.muted,
          }}
        />
      )}
      <TextField
        icon={KeyRound}
        label="Mot de passe"
        hint={`${PASSWORD_MIN_LENGTH} caractères ou plus`}
        secret
        value={password}
        onChange={(typed) => {
          setPassword(typed)
          setRefused(null)
        }}
        error={refused}
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
      />
      <Failure>{failure}</Failure>
      <Button
        label="Créer mon compte"
        busy={busy}
        disabled={!email.trim() || !password}
        onPress={create}
      />
      {linkRefused && (
        <TextLink
          label={HAVE_ACCOUNT}
          onPress={() => router.dismissTo('/connexion')}
        />
      )}
    </>
  )
}

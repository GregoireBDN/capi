import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
  newPasswordProblem,
  PASSWORD_MIN_LENGTH,
} from '@capi/shared/password'
import {
  askForLink,
  CHANGE_EMAIL,
  EMAIL_OR_LINK,
  signUpTrouble,
} from '@capi/shared/sign-up-refusal'
import { KeyRound, Mail } from 'lucide-react-native'
import { useState } from 'react'
import { useTheme } from '#/lib/theme'
import { invitationSignUpControllerAccept } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT } from '#/ui/T'
import { ApiError } from '#/lib/session-fetch'
import { useNoAnswer } from '#/lib/use-no-answer'
import { Button } from '#/ui/Button'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { Failure } from './AuthFrame'
import { QuietLine, SignUpTroubleCard } from './SignUpTroubleCard'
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
  onStopped,
}: {
  code: string
  invitation: InvitationPreviewDto
  onSignedUp: () => Promise<void>
  /** A drawing takes the form's place, or gives it back. */
  onStopped: (stopped: boolean) => void
}) {
  const theme = useTheme()
  const ownEmail = invitation.email === null
  const [email, setEmail] = useState(invitation.email ?? '')
  const [emailRefused, setEmailRefused] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [refused, setRefused] = useState<string | null>(null)
  /** What the API answered when it stopped there; 0 is no answer at all. */
  const [stopped, setStopped] = useState<number | null>(null)
  const offline = useNoAnswer() === 'offline'
  const { busy, failure, run } = useAttempt()

  const stop = (status: number | null) => {
    setStopped(status)
    onStopped(status !== null)
  }

  const create = () => {
    const problem = newPasswordProblem(password)
    const typo = !EMAIL.test(email.trim())
    setRefused(problem)
    setEmailRefused(typo ? 'Email invalide' : null)
    if (problem || typo) return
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
      'Ça n’a pas marché, réessaie',
      (error) => {
        if (!(error instanceof ApiError)) return false
        const leaked = isBreachedPassword(error.body)
        if (leaked) setRefused(BREACHED_PASSWORD_LABEL)
        const drawn =
          !leaked && signUpTrouble(error.status, { ownEmail, offline }) !== null
        stop(drawn ? error.status : null)
        return leaked || drawn
      },
    )
  }
  const trouble =
    stopped === null ? null : signUpTrouble(stopped, { ownEmail, offline })
  // What was typed is kept: « Réessayer » sends it again.
  if (trouble)
    return (
      <SignUpTroubleCard trouble={trouble} onRetry={create} busy={busy}>
        {trouble === 'link' && (
          <QuietLine>{askForLink(invitation.invitedBy)}</QuietLine>
        )}
        {trouble === 'email' && (
          <>
            <QuietLine>{EMAIL_OR_LINK}</QuietLine>
            <TextLink label={CHANGE_EMAIL} onPress={() => stop(null)} />
          </>
        )}
      </SignUpTroubleCard>
    )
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
    </>
  )
}

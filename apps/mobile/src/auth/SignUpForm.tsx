import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
  newPasswordProblem,
  PASSWORD_MIN_LENGTH,
} from '@capi/shared/password'
import { KeyRound, Lock, Mail, UserRound } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { invitationSignUpControllerAccept } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { Failure } from './AuthFrame'
import { useAttempt } from './use-attempt'

/** A typo caught before the trip: the API has the last word. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * The invited friend's account (#546): who invites, a name, the email and a
 * password. The email is locked when the invitation was sent to it; from a
 * link the owner shared (#1693), the friend types their own. The API signs
 * in at once.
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
  const [name, setName] = useState(invitation.name)
  const ownEmail = invitation.email === null
  const [email, setEmail] = useState(invitation.email ?? '')
  const [emailRefused, setEmailRefused] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [refused, setRefused] = useState<string | null>(null)
  const { busy, failure, run } = useAttempt()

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
            name: name.trim(),
            email: ownEmail ? email.trim() : undefined,
            password,
          },
        })
        await onSignedUp()
      },
      ownEmail
        ? 'Cet email a déjà un compte, ou le lien a expiré'
        : 'Le lien a peut-être expiré : demande-en un nouveau',
      (error) => {
        if (!(error instanceof ApiError) || !isBreachedPassword(error.body))
          return false
        setRefused(BREACHED_PASSWORD_LABEL)
        return true
      },
    )
  }
  return (
    <>
      <InvitedBy name={invitation.invitedBy} />
      <TextField
        icon={UserRound}
        label="Nom"
        value={name}
        onChange={setName}
        autoComplete="name"
        textContentType="name"
        maxLength={255}
      />
      <TextField
        icon={ownEmail ? Mail : Lock}
        label="Email"
        value={email}
        onChange={(typed) => {
          setEmail(typed)
          setEmailRefused(null)
        }}
        locked={!ownEmail}
        error={emailRefused}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="username"
      />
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
      {invitation.tester && <TesterLine />}
      <Failure>{failure}</Failure>
      <Button
        label="Créer mon compte"
        busy={busy}
        disabled={!name.trim() || !email.trim() || !password}
        onPress={create}
      />
    </>
  )
}

/** What a tester is told before the account exists (#1523), as on the web. */
function TesterLine() {
  const theme = useTheme()
  return (
    <T size={16} color={theme.muted}>
      Tu testes Capi : la personne qui t’invite verra où tu en es, le temps
      passé et ce qui te bloque. Jamais tes comptes ni tes montants. Tu pourras
      dire non dans Réglages › Confidentialité.
    </T>
  )
}

function InvitedBy({ name }: { name: string | null }) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 18,
        backgroundColor: theme.band,
      }}
    >
      <Disc solid monogram={name ?? 'Capi'} color={theme.primary} />
      <T style={{ flex: 1 }}>
        {name ? (
          <>
            <T weight={600}>{name}</T> t’invite sur Capi
          </>
        ) : (
          'Tu es invité sur Capi'
        )}
      </T>
    </View>
  )
}

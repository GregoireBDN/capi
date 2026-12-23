import { router } from 'expo-router'
import { Mail, MailCheck } from 'lucide-react-native'
import { useState } from 'react'
import { authControllerForgotPassword } from '#/api'
import { AuthFrame, Failure } from '#/auth/AuthFrame'
import { useProof } from '#/auth/proof'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'

/**
 * Asks for the reset link; it opens in the browser, where the new password
 * is chosen, then signs in here. Whether the account exists is never said.
 */
export default function Forgotten() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const proof = useProof()
  const { busy, failure, run } = useAttempt()
  const send = () =>
    void run(async () => {
      await authControllerForgotPassword<true>({
        body: { email: email.trim(), proof: await proof.take() },
      })
      haptic.done()
      setSent(true)
    }, 'Email invalide')
  return (
    <AuthFrame
      title={sent ? undefined : 'Mot de passe oublié'}
      foot={
        <TextLink
          label="Retour à la connexion"
          onPress={() => router.dismissTo('/connexion')}
        />
      }
    >
      {sent ? (
        <EmptyState
          inline
          icon={MailCheck}
          title="Regarde tes emails"
          note="Si ce compte existe, le lien vient de partir."
        />
      ) : (
        <>
          <TextField
            icon={Mail}
            label="Email"
            value={email}
            onChange={setEmail}
            autoCapitalize="none"
            autoFocus
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
          />
          <Failure>{failure}</Failure>
          <Button
            label="Envoyer le lien"
            busy={busy}
            disabled={!email.includes('@')}
            onPress={send}
          />
        </>
      )}
    </AuthFrame>
  )
}

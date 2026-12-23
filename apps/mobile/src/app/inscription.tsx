import { router, useLocalSearchParams } from 'expo-router'
import { Link2 } from 'lucide-react-native'
import { useState } from 'react'
import { invitationSignUpControllerPreview } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { AuthFrame, Failure } from '#/auth/AuthFrame'
import { SignUpForm } from '#/auth/SignUpForm'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { invitationCode } from '#/lib/invitation'
import { signedIn } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { welcomeNext } from '#/lib/welcome'
import { openWeb } from '#/nav/open-web'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'

/**
 * Signing up with an invitation: its link is pasted here. Until the installed
 * app can own Capi's links, a tap on it in the email opens the browser.
 */
export default function SignUp() {
  const theme = useTheme()
  const { code: given } = useLocalSearchParams<{ code?: string }>()
  const [link, setLink] = useState(given ?? '')
  const [found, setFound] = useState<{
    code: string
    invitation: InvitationPreviewDto
  }>()
  const { busy, failure, run } = useAttempt()
  const code = invitationCode(link)

  const look = () =>
    void run(async () => {
      if (!code) return
      const { data } = await invitationSignUpControllerPreview<true>({
        body: { code },
      })
      haptic.open()
      setFound({ code, invitation: data })
    }, 'Lien expiré : demande une nouvelle invitation')

  const back = (
    <TextLink
      label="Retour à la connexion"
      onPress={() => router.dismissTo('/connexion')}
    />
  )
  if (found)
    return (
      <AuthFrame
        foot={
          <>
            <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
              En créant ton compte, tu acceptes :
            </T>
            <TextLink
              label="Conditions d’utilisation"
              onPress={() => openWeb('/conditions')}
            />
            <TextLink
              label="Politique de confidentialité"
              onPress={() => openWeb('/confidentialite')}
            />
          </>
        }
      >
        <SignUpForm
          {...found}
          onSignedUp={async () => {
            haptic.done()
            welcomeNext()
            await signedIn()
          }}
        />
      </AuthFrame>
    )
  return (
    <AuthFrame title="Sur invitation" foot={back}>
      <TextField
        icon={Link2}
        label="Lien de l’invitation"
        value={link}
        onChange={setLink}
        autoCapitalize="none"
        autoComplete="off"
        autoFocus
      />
      <Failure>{failure}</Failure>
      <Button label="Continuer" busy={busy} disabled={!code} onPress={look} />
    </AuthFrame>
  )
}

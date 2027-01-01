import { askForLink, signUpTrouble } from '@capi/shared/sign-up-refusal'
import { router, useLocalSearchParams } from 'expo-router'
import { Link2 } from 'lucide-react-native'
import { useEffect, useEffectEvent, useState } from 'react'
import { invitationSignUpControllerPreview } from '#/api'
import type { InvitationPreviewDto } from '#/api/types.gen'
import { AuthFrame, Failure } from '#/auth/AuthFrame'
import { SignUpForm } from '#/auth/SignUpForm'
import { QuietLine, SignUpTroubleCard } from '#/auth/SignUpTroubleCard'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { invitationCode } from '#/lib/invitation'
import { signedIn } from '#/lib/queries'
import { ApiError } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { welcomeStartsAfresh } from '#/lib/welcome'
import { useNoAnswer } from '#/lib/use-no-answer'
import { openWeb } from '#/nav/open-web'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { TextLink } from '#/ui/TextLink'
import { TesterStep } from '#/welcome/TesterStep'

/**
 * The sentence under the card. Its own component: inside the frame, its
 * colours are the blue's.
 */
function Consent() {
  const theme = useTheme()
  const link = (label: string, path: string) => (
    <T
      size={15}
      color={theme.foreground}
      accessibilityRole="link"
      onPress={() => openWeb(path)}
      style={{ textDecorationLine: 'underline' }}
    >
      {label}
    </T>
  )
  return (
    <T size={15} style={{ textAlign: 'center', lineHeight: 24 }}>
      Tu acceptes les {link('conditions', '/conditions')} et la{'\n'}
      {link('politique de confidentialité', '/confidentialite')}.
    </T>
  )
}

/** Reading an invitation: no address is typed yet. */
const OF_A_LINK = { ownEmail: false, offline: false }

/**
 * Signing up with an invitation. A tap on its link in the email opens this
 * page with the code, read at once (#1666, `lib/invitation.ts`); where the
 * iPhone opens the browser instead, the link is pasted here.
 */
export default function SignUp() {
  const { code: given } = useLocalSearchParams<{ code?: string }>()
  const [link, setLink] = useState(given ?? '')
  const [found, setFound] = useState<{
    code: string
    invitation: InvitationPreviewDto
  }>()
  /** A tester has read what is counted (#1523). */
  const [told, setTold] = useState(false)
  /** What the API answered when it stopped there; 0 is no answer at all. */
  const [stopped, setStopped] = useState<number | null>(null)
  const offline = useNoAnswer() === 'offline'
  const { busy, failure, run } = useAttempt()
  const code = invitationCode(link)

  const look = (code: string) =>
    void run(
      async () => {
        const { data } = await invitationSignUpControllerPreview<true>({
          body: { code },
        })
        haptic.open()
        setStopped(null)
        setFound({ code, invitation: data })
      },
      'Ça n’a pas marché, réessaie',
      (error) => {
        const drawn =
          error instanceof ApiError &&
          signUpTrouble(error.status, OF_A_LINK) !== null
        setStopped(drawn ? error.status : null)
        return drawn
      },
    )

  // Also when the link is tapped while this page is already open.
  const arrive = useEffectEvent((from: string) => {
    setLink(from)
    const tapped = invitationCode(from)
    if (tapped) look(tapped)
  })
  useEffect(() => {
    if (given) arrive(given)
  }, [given])

  const back = (
    <TextLink
      label="Retour à la connexion"
      onPress={() => router.dismissTo('/connexion')}
    />
  )
  if (found?.invitation.tester && !told)
    return <TesterStep onNext={() => setTold(true)} />
  if (found)
    return (
      <AuthFrame
        line={
          stopped === null ? `Bienvenue, ${found.invitation.name}` : undefined
        }
        foot={stopped === null && <Consent />}
      >
        <SignUpForm
          {...found}
          onStopped={(now) => setStopped(now ? 0 : null)}
          onSignedUp={async () => {
            haptic.done()
            welcomeStartsAfresh()
            await signedIn()
          }}
        />
      </AuthFrame>
    )
  const trouble =
    stopped === null ? null : signUpTrouble(stopped, { ...OF_A_LINK, offline })
  if (trouble)
    return (
      <AuthFrame
        foot={
          <TextLink
            label="Coller un autre lien"
            onPress={() => setStopped(null)}
          />
        }
      >
        <SignUpTroubleCard
          trouble={trouble}
          busy={busy}
          onRetry={() => code && look(code)}
        >
          {trouble === 'link' && <QuietLine>{askForLink()}</QuietLine>}
        </SignUpTroubleCard>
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
        autoFocus={!given}
      />
      <Failure>{failure}</Failure>
      <Button
        label="Continuer"
        busy={busy}
        disabled={!code}
        onPress={() => code && look(code)}
      />
    </AuthFrame>
  )
}

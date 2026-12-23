import { Mail, RefreshCw } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import { authControllerResendVerification } from '#/api'
import { AuthFrame, Failure } from '#/auth/AuthFrame'
import { useProof } from '#/auth/proof'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { signedIn, signOut, useMe } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'

const ASK_EVERY_MS = 4_000

/**
 * An account whose address is not verified yet reads nothing (#567). The
 * link opens in the browser; this screen asks again and moves on by itself.
 */
export default function VerifyEmail() {
  const theme = useTheme()
  const me = useMe().data
  const proof = useProof()
  const [sent, setSent] = useState(false)
  const { busy, failure, run } = useAttempt()
  useEffect(() => {
    const timer = setInterval(() => void signedIn(), ASK_EVERY_MS)
    return () => clearInterval(timer)
  }, [])
  const resend = () =>
    void run(async () => {
      await authControllerResendVerification<true>({
        body: { proof: await proof.take() },
      })
      haptic.done()
      setSent(true)
    }, 'L’email n’est pas parti, réessaie')
  return (
    <AuthFrame
      foot={<TextLink label="Se déconnecter" onPress={() => void signOut()} />}
    >
      <View style={{ alignItems: 'center', gap: 12 }}>
        <Disc icon={Mail} color={theme.primary} size={68} />
        <T size={22} weight={600} accessibilityRole="header">
          Vérifie ton email
        </T>
        <T weight={500} numberOfLines={1}>
          {me?.email}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator color={theme.primary} />
          <T size={16.5} color={theme.muted}>
            En attente
          </T>
        </View>
      </View>
      <Failure>{failure}</Failure>
      <Button
        kind="quiet"
        icon={RefreshCw}
        label={sent ? 'Nouvel email envoyé' : 'Renvoyer'}
        busy={busy}
        disabled={sent}
        onPress={resend}
      />
    </AuthFrame>
  )
}

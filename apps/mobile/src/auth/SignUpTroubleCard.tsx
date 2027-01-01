import { mayTryAgain, SIGN_UP_TROUBLES } from '@capi/shared/sign-up-refusal'
import type { SignUpTrouble } from '@capi/shared/sign-up-refusal'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { ErrorArt } from '#/ui/ErrorScreen'
import { T } from '#/ui/T'

/**
 * A sign-up that did not pass, the owner's « Un dessin et un bouton »
 * (2027-01-01, #1922), as on the web: in place of the form, the drawing of
 * Capi's error screens, what happened, and the way out on the one button.
 */
export function SignUpTroubleCard({
  trouble,
  onRetry,
  busy,
  children,
}: {
  trouble: SignUpTrouble
  onRetry: () => void
  busy: boolean
  /** Quiet, under the button: the other way out. */
  children?: ReactNode
}) {
  const { title, action } = SIGN_UP_TROUBLES[trouble]
  return (
    <View style={{ gap: 14 }}>
      <ErrorArt kind={trouble === 'email' ? 'link' : trouble} width={210} />
      <T
        size={22}
        weight={600}
        accessibilityRole="header"
        style={{ textAlign: 'center' }}
      >
        {title}
      </T>
      <Button
        label={action}
        busy={busy}
        onPress={
          mayTryAgain(trouble) ? onRetry : () => router.dismissTo('/connexion')
        }
      />
      {children}
    </View>
  )
}

/** One short line under the button, in quiet type. */
export function QuietLine({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
      {children}
    </T>
  )
}

import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import { Eye, Lock } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { pale, useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Button } from '#/ui/Button'
import { T } from '#/ui/T'
import { AuthFrame } from './AuthFrame'

/**
 * What a tester is told before the account exists (#1523), on a screen of its
 * own as on the web (the owner, 2026-12-29): what the person who invites
 * sees, what they never see, then « OK » opens the account.
 */
export function TesterStep({
  invitedBy,
  onNext,
}: {
  invitedBy: string | null
  onNext: () => void
}) {
  const theme = useTheme()
  return (
    <AuthFrame title={TESTER_SIGN_UP.title}>
      <Told
        icon={Eye}
        color={theme.primary}
        title={TESTER_SIGN_UP.seenBy(invitedBy)}
        lines={TESTER_SIGN_UP.seen}
      />
      <Told
        icon={Lock}
        color={theme.good}
        title={TESTER_SIGN_UP.neverSeen}
        lines={TESTER_SIGN_UP.never}
      />
      <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
        {TESTER_SIGN_UP.refuse}
      </T>
      <Button label={TESTER_SIGN_UP.go} onPress={onNext} />
    </AuthFrame>
  )
}

function Told({
  icon: Icon,
  color,
  title,
  lines,
}: {
  icon: LucideIcon
  color: string
  title: string
  lines: readonly string[]
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: 12,
        padding: 16,
        borderRadius: radii.control,
        backgroundColor: pale(color, theme.card, theme),
      }}
    >
      <View style={{ paddingTop: 2 }}>
        <Icon size={20} color={color} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T weight={600}>{title}</T>
        {lines.map((line) => (
          <T key={line}>{line}</T>
        ))}
      </View>
    </View>
  )
}

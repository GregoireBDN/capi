import type { AccountKind } from '@capi/shared/dashboard'
import { dueText } from '@capi/shared/account-values'
import { ChevronRight, ClockAlert } from 'lucide-react-native'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

/**
 * An investment whose value is old, as on the web (`DueNote`): a white bubble
 * like a toast's, a solid amber clock and a few words in ink. It opens what
 * the page's round key opens; without one, it only says so.
 */
export function DueNote({
  type,
  onUpdate,
}: {
  type: AccountKind
  onUpdate?: () => void
}) {
  const theme = useTheme()
  const text = dueText(type, onUpdate !== undefined)
  return (
    <Press
      accessibilityRole={onUpdate ? 'button' : 'text'}
      accessibilityLabel={text}
      disabled={!onUpdate}
      onPress={onUpdate}
      style={{
        gap: 9,
        height: 44,
        paddingLeft: 8,
        paddingRight: onUpdate ? 10 : 16,
        borderRadius: 22,
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        backgroundColor: theme.card,
        boxShadow: theme.shadow,
      }}
    >
      <Disc
        solid
        size={28}
        icon={ClockAlert}
        color={theme.warning}
        glyph={theme.onWarning}
      />
      <T size={16.5} weight={600}>
        {text}
      </T>
      {onUpdate && <ChevronRight size={20} color={theme.muted} />}
    </Press>
  )
}

import type { LineTag } from '@capi/shared/statement-line'
import {
  ArrowLeftRight,
  CalendarClock,
  HandCoins,
  Handshake,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { T } from '#/ui/T'

const ICONS: Record<LineTag['kind'], LucideIcon> = {
  repayment: Handshake,
  subscription: CalendarClock,
  share: HandCoins,
  transfer: ArrowLeftRight,
  'one-off': Zap,
}

/** What was said of a statement's line, in blue under its name (#1833). */
export function LineTags({ tags }: { tags: readonly LineTag[] }) {
  const theme = useTheme()
  const Icon = ICONS[tags[0].kind]
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon size={15} color={theme.primary} strokeWidth={2.2} />
      <T
        size={16.5}
        weight={500}
        color={theme.primary}
        numberOfLines={1}
        style={{ flex: 1 }}
      >
        {tags.map(({ label }) => label).join(' · ')}
      </T>
    </View>
  )
}

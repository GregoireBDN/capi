import { importsStatus, statusLine } from '@capi/shared/statements'
import {
  Check,
  ChevronRight,
  Hourglass,
  TriangleAlert,
} from 'lucide-react-native'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import type { Group } from './AccountMonths'

/**
 * The bank accounts of Relevés, one line each in one card (the owner's
 * « Une ligne par compte », 2026-12-26, as on the web): its icon, its name,
 * the months missing in amber or the day of its last import (an hourglass
 * while a preview waits). A line opens the account's page.
 */
export function AccountLines({
  groups,
  today,
  onOpen,
}: {
  groups: readonly Group[]
  today: string
  onOpen: (accountId: string) => void
}) {
  return (
    <Card style={{ paddingVertical: 4 }}>
      {groups.map((group) => (
        <Line
          key={group.id}
          group={group}
          today={today}
          onOpen={() => onOpen(group.id)}
        />
      ))}
    </Card>
  )
}

function Line({
  group,
  today,
  onOpen,
}: {
  group: Group
  today: string
  onOpen: () => void
}) {
  const theme = useTheme()
  const icon = ACCOUNT_ICONS[group.type]
  const status = importsStatus(group, today)
  const words = statusLine(status)
  const late = status.missing.length > 0
  const Sign = status.waiting ? Hourglass : status.last ? Check : null
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`${group.name}, ${words}, voir les relevés`}
      onPress={onOpen}
      style={{
        minHeight: 66,
        gap: 13,
        paddingVertical: 10,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <Disc icon={icon.icon} color={theme[icon.tone]} size={44} />
      <View style={{ flex: 1, gap: 1 }}>
        <T weight={600} numberOfLines={1}>
          {group.name}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {late ? (
            <TriangleAlert size={15} color={theme.amber} />
          ) : (
            Sign && (
              <Sign
                size={15}
                color={status.waiting ? theme.amber : theme.good}
              />
            )
          )}
          <T
            size={16.5}
            weight={late ? 600 : 400}
            color={late ? theme.amber : theme.muted}
            numberOfLines={1}
            style={{ flexShrink: 1 }}
          >
            {words}
          </T>
        </View>
      </View>
      <ChevronRight size={20} color={theme.muted} />
    </Press>
  )
}

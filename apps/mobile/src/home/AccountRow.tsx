import { Clock } from 'lucide-react-native'
import { View } from 'react-native'
import { formatWholeEuros } from '@capi/shared/money'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import type { AccountType } from '#/api/types.gen'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { T, TIGHT_TEXT } from '#/ui/T'
import { openPage } from './open'

/**
 * One account as a card of its own: its kind's disc, its name on up to two
 * lines, « À mettre à jour » under it when its figure is old, the figure.
 * The card opens the account.
 */
export function AccountRow({
  account,
  cents,
  stale,
  left,
}: {
  account: { id: string; name: string; type: AccountType }
  cents: number | null
  stale: boolean
  /** A gift card (#941): the share of it left, in %, as a thin bar. */
  left?: number
}) {
  const theme = useTheme()
  const { icon, tone } = ACCOUNT_ICONS[account.type]
  const figure = cents === null ? '—' : formatWholeEuros(cents)
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        onPress={() => openPage(`/accounts/${account.id}`)}
        accessibilityLabel={`${account.name}, ${figure}${stale ? ', à mettre à jour' : ''}`}
        style={{
          minHeight: 64,
          gap: 13,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <Disc icon={icon} color={theme[tone]} />
        <View style={{ flex: 1, gap: 3 }}>
          <T weight={500} numberOfLines={2}>
            {account.name}
          </T>
          {stale && (
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              <Clock size={14} color={theme.amber} />
              <T
                size={15.5}
                weight={500}
                color={theme.amber}
                numberOfLines={1}
                style={{ flexShrink: 1 }}
              >
                À mettre à jour
              </T>
            </View>
          )}
          {left !== undefined && (
            <View style={{ marginTop: 3 }}>
              <Meter
                height={6}
                value={Math.round(left)}
                max={100}
                color={theme[tone]}
              />
            </View>
          )}
        </View>
        <T
          weight={600}
          tabular
          numberOfLines={1}
          maxFontSizeMultiplier={TIGHT_TEXT}
          style={{ flexShrink: 0 }}
        >
          {figure}
        </T>
      </Press>
    </Card>
  )
}

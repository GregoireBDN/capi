import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { formatWholeEuros } from '@capi/shared/money'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { Disc } from '#/ui/Disc'
import { T } from '#/ui/T'
import { SectionTitle } from './SectionTitle'

/** « Soldes »: a card an account. */
export function BalancesSection({
  overview,
  widget,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
}) {
  const theme = useTheme()
  const accounts = overview.accounts.filter(
    ({ id }) => widget.accountIds === null || widget.accountIds.includes(id),
  )
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Soldes</SectionTitle>
      {accounts.map((account) => {
        const { icon, tone } = ACCOUNT_ICONS[account.type]
        return (
          <View
            key={account.id}
            style={{
              minHeight: 64,
              borderRadius: 30,
              paddingHorizontal: 14,
              gap: 13,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: theme.card,
              boxShadow: theme.shadow,
            }}
          >
            <Disc icon={icon} color={theme[tone] as string} />
            <T weight={500} numberOfLines={2} style={{ flex: 1 }}>
              {account.name}
            </T>
            <T weight={600} tabular>
              {account.balanceCents === null
                ? '—'
                : formatWholeEuros(account.balanceCents)}
            </T>
          </View>
        )
      })}
    </View>
  )
}

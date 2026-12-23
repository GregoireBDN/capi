import { moduleOfAccountType } from '@capi/shared/modules'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { formatWholeEuros } from '@capi/shared/money'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'

/** « Soldes »: a card an account. */
export function BalancesSection({
  overview,
  widget,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
}) {
  const theme = useTheme()
  const isOn = useModules()
  const accounts = overview.accounts.filter(({ id, type }) => {
    const module = moduleOfAccountType(type)
    if (module && !isOn(module)) return false
    return widget.accountIds === null || widget.accountIds.includes(id)
  })
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Soldes</SectionTitle>
      {accounts.map((account) => {
        const { icon, tone } = ACCOUNT_ICONS[account.type]
        return (
          <Row
            key={account.id}
            card
            leading={<Disc icon={icon} color={theme[tone]} />}
            title={account.name}
            amount={
              account.balanceCents === null
                ? '—'
                : formatWholeEuros(account.balanceCents)
            }
          />
        )
      })}
    </View>
  )
}

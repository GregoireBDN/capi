import {
  balanceSections,
  leftShare,
  pickAccounts,
  sortByBalance,
} from '@capi/shared/dashboard'
import { moduleOfAccountType } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { AccountRow } from './AccountRow'
import { openEditor, openPage } from './open'
import { Quiet } from './Quiet'

/**
 * « Soldes »: in sections (Liquidités, Placements, Crypto), a card an
 * account, in the owner's order or by balance.
 */
export function BalancesSection({
  overview,
  widget,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
}) {
  const theme = useTheme()
  const isOn = useModules()
  // What is left on each gift card, from the accounts list (its credit).
  const all = useQuery(accountsQuery).data ?? []
  const giftLeft = new Map(
    all
      .filter((account) => account.type === 'gift_card')
      .map((account) => [account.id, leftShare(account)]),
  )
  // An account of a switched-off kind leaves the card (#983).
  const picked = pickAccounts(overview.accounts, widget.accountIds).filter(
    ({ type }) => {
      const module = moduleOfAccountType(type)
      return !module || isOn(module)
    },
  )
  const sort = widget.settings.balancesSort
  const accounts =
    sort === 'desc' || sort === 'asc' ? sortByBalance(picked, sort) : picked
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle onOpen={() => openPage('/accounts')}>Soldes</SectionTitle>
      {accounts.length === 0 && (
        <Quiet onChoose={() => openEditor(widget.type)}>Aucun compte</Quiet>
      )}
      <View style={{ gap: 16 }}>
        {balanceSections(accounts).map((section) => (
          <View
            key={section.id}
            accessibilityLabel={section.title}
            style={{ gap: 11 }}
          >
            <T
              size={15.5}
              weight={500}
              color={theme.muted}
              style={{ paddingHorizontal: 5, marginBottom: -3 }}
            >
              {section.title}
            </T>
            {section.accounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                cents={account.balanceCents}
                stale={account.stale && account.dataUntil !== null}
                left={giftLeft.get(account.id)}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
}

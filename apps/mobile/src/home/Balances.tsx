import {
  balanceSections,
  leftShare,
  pickAccounts,
  sortByBalance,
  withoutPlacements,
} from '@capi/shared/dashboard'
import { moduleOfAccountType } from '@capi/shared/modules'
import { formatWholeEuros } from '@capi/shared/money'
import { useQuery } from '@tanstack/react-query'
import { View } from 'react-native'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import type { DashboardOverviewDto, DashboardWidgetDto } from '#/api/types.gen'
import { BigFigure } from '#/ui/BigFigure'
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
  shown,
}: {
  overview: DashboardOverviewDto
  widget: DashboardWidgetDto
  /** The elements drawn on the dashboard. */
  shown: readonly DashboardWidgetDto[]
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
  const chosen = pickAccounts(overview.accounts, widget.accountIds).filter(
    ({ type }) => {
      const module = moduleOfAccountType(type)
      return !module || isOn(module)
    },
  )
  // The investments « Placements » shows are not listed twice (the owner's
  // « A · Chacun son rôle », 2026-12-26).
  const picked = withoutPlacements(chosen, shown)
  const sort = widget.settings.balancesSort
  const accounts =
    sort === 'desc' || sort === 'asc' ? sortByBalance(picked, sort) : picked
  // Every account it would list is under « Placements »: nothing to add.
  if (accounts.length === 0 && chosen.length > 0) return null
  const sections = balanceSections(accounts)
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle onOpen={() => openPage('/accounts')}>Soldes</SectionTitle>
      {accounts.length === 0 && (
        <Quiet onChoose={() => openEditor(widget.type)}>Aucun compte</Quiet>
      )}
      {/* What the listed accounts hold, as on « Placements ». */}
      {accounts.length > 0 && (
        <BigFigure
          size="card"
          name="Soldes"
          value={formatWholeEuros(
            accounts.reduce(
              (sum, { balanceCents }) => sum + (balanceCents ?? 0),
              0,
            ),
          )}
        />
      )}
      <View style={{ gap: 16, marginTop: 6 }}>
        {sections.map((section) => (
          <View
            key={section.id}
            accessibilityLabel={section.title}
            style={{ gap: 11 }}
          >
            {/* One section alone needs no name: the title says it. */}
            {sections.length > 1 && (
              <T
                size={15.5}
                weight={500}
                color={theme.muted}
                style={{ paddingHorizontal: 5, marginBottom: -3 }}
              >
                {section.title}
              </T>
            )}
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

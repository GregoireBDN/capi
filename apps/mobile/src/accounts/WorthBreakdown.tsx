import { formatWholeEuros } from '@capi/shared/money'
import { breakdownByType, breakdownSections } from '@capi/shared/net-worth'
import type {
  BreakdownSection,
  NetWorthPoint,
  WorthAccount,
} from '@capi/shared/net-worth'
import { router } from 'expo-router'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { Meter } from '#/ui/Meter'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'

type Row = BreakdownSection['accounts'][number]

const ROW = {
  minHeight: 64,
  gap: 13,
  paddingVertical: 10,
  paddingHorizontal: 14,
  flexDirection: 'row',
  alignItems: 'center',
} as const

/**
 * One account as a card that opens it: its operations (cash) or its page
 * (investments); a plain card for an account the list no longer has.
 */
function AccountCard({
  row,
  label,
  children,
}: {
  row: Row
  label: string
  children: ReactNode
}) {
  const { account, accountId } = row
  if (!account)
    return (
      <Card style={{ borderRadius: 30 }}>
        <View accessible accessibilityLabel={label} style={ROW}>
          {children}
        </View>
      </Card>
    )
  return (
    <Card style={{ borderRadius: 30 }}>
      <Press
        sink={0.98}
        accessibilityLabel={label}
        accessibilityHint={
          account.group === 'cash'
            ? 'Voir les opérations'
            : 'Voir la valeur et le résultat'
        }
        onPress={() => {
          haptic.open()
          if (account.group === 'cash')
            router.push({
              pathname: '/transactions',
              params: { account: accountId },
            })
          else router.push(`/accounts/${accountId}`)
        }}
        style={ROW}
      >
        {children}
      </Press>
    </Card>
  )
}

/** An account: its kind's disc, its name over its share as a bar, its balance. */
function AccountShare({ row, share }: { row: Row; share: number }) {
  const theme = useTheme()
  const { icon, tone } = ACCOUNT_ICONS[row.type]
  const name = row.account?.name ?? 'Compte'
  const figure = formatWholeEuros(row.balanceCents)
  return (
    <AccountCard
      row={row}
      label={`${name}, ${figure}, ${Math.round(share * 100)} % du patrimoine`}
    >
      <Disc icon={icon} color={theme[tone]} />
      <View style={{ flex: 1, gap: 6 }}>
        <T weight={500} numberOfLines={2}>
          {name}
        </T>
        <Meter height={6} value={share} max={1} color={theme[tone]} />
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
    </AccountCard>
  )
}

/**
 * « Répartition » at the month end shown (#1095, the owner's « un élément
 * par compte, avec leur picto »): its total at the title's end, then
 * Liquidités, Placements and Crypto, each a small name with its total, then
 * a card per account.
 */
export function WorthBreakdown({
  point,
  accounts,
}: {
  point: NetWorthPoint
  accounts: WorthAccount[]
}) {
  const theme = useTheme()
  const sections = breakdownSections(breakdownByType(point, accounts))
  const positive = sections
    .flatMap((section) => section.accounts)
    .reduce((sum, row) => sum + Math.max(0, row.balanceCents), 0)
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle
        end={
          <T
            weight={600}
            tabular
            numberOfLines={1}
            maxFontSizeMultiplier={TIGHT_TEXT}
            accessibilityLabel={`Total ${formatWholeEuros(point.netWorthCents)}`}
          >
            {formatWholeEuros(point.netWorthCents)}
          </T>
        }
      >
        Répartition
      </SectionTitle>
      <View style={{ gap: 16 }}>
        {sections.map((section) => (
          <View key={section.id} style={{ gap: 11 }}>
            <View
              style={{
                gap: 12,
                paddingHorizontal: 5,
                marginBottom: -3,
                flexDirection: 'row',
                justifyContent: 'space-between',
              }}
            >
              <T size={15.5} weight={500} color={theme.muted}>
                {section.title}
              </T>
              <T size={15.5} weight={500} tabular color={theme.muted}>
                {formatWholeEuros(section.totalCents)}
              </T>
            </View>
            {section.accounts.map((row) => (
              <AccountShare
                key={row.accountId}
                row={row}
                share={
                  positive > 0 ? Math.max(0, row.balanceCents) / positive : 0
                }
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
}

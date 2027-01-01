import { isInvestmentType } from '@capi/shared/accounts'
import { currentDay } from '@capi/shared/calendar'
import { accountTileTone } from '@capi/shared/page-tile'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Settings2 } from 'lucide-react-native'
import { View } from 'react-native'
import { BalanceOnlyPage } from '#/accounts/BalanceOnlyPage'
import { CashPage } from '#/accounts/CashPage'
import { GiftCardPage } from '#/accounts/GiftCardPage'
import { accountQuery } from '#/accounts/queries'
import { VoucherPage } from '#/accounts/VoucherPage'
import type { AccountDto } from '#/api/types.gen'
import { SourceRow } from '#/bank/SourceRow'
import { CryptoAccountPage } from '#/crypto/AccountPage'
import { InvestmentPage } from '#/investments/Page'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { radii } from '#/lib/tokens'

/** What the page shows under its header, by the account's kind. */
function Body({ account, today }: { account: AccountDto; today: string }) {
  const edit = (
    <Button
      kind="card"
      icon={Settings2}
      label="Modifier le compte"
      onPress={() => {
        haptic.open()
        router.push({ pathname: '/compte', params: { id: account.id } })
      }}
    />
  )
  if (account.type === 'crypto')
    return <CryptoAccountPage account={account} today={today} edit={edit} />
  if (isInvestmentType(account.type))
    return <InvestmentPage account={account} today={today} edit={edit} />
  if (account.type === 'meal_voucher')
    return <VoucherPage account={account} edit={edit} />
  return (
    <>
      <ByKind account={account} today={today} />
      <PageEnd>{edit}</PageEnd>
    </>
  )
}

/** The accounts whose page ends with « Modifier le compte » alone. */
function ByKind({ account, today }: { account: AccountDto; today: string }) {
  if (account.type === 'gift_card')
    return <GiftCardPage account={account} today={today} />
  if (account.balanceOnly)
    return (
      <BalanceOnlyPage
        account={account}
        today={today}
        source={<SourceRow account={account} today={today} />}
      />
    )
  return (
    <CashPage
      account={account}
      today={today}
      source={<SourceRow bare account={account} today={today} />}
    />
  )
}

/**
 * An account's page, at the web's address: a checking or savings account,
 * a meal-voucher card, a gift card, one followed by its balance alone, or
 * a crypto account (#1341), or a PEA, a compte-titres, a life insurance or
 * employee savings (#1340).
 */
export default function Account() {
  const theme = useTheme()
  const { accountId } = useLocalSearchParams<{ accountId: string }>()
  const account = useQuery(accountQuery(accountId))
  const today = currentDay()

  if (account.isError && !account.data)
    return (
      <LoadError
        error={account.error}
        busy={account.isFetching}
        onRetry={() => void account.refetch()}
      />
    )
  const current = account.data
  return (
    <Screen>
      <PageHeader
        title={current?.name ?? 'Compte'}
        subtitle={
          current
            ? [current.institution, current.archivedAt && 'Archivé']
                .filter(Boolean)
                .join(' · ') || undefined
            : undefined
        }
        icon={current ? ACCOUNT_ICONS[current.type].icon : undefined}
        color={current && theme[accountTileTone(current.type)]}
        back={{ label: 'Patrimoine', href: '/accounts' }}
        noFigure
      />
      {current ? <Body account={current} today={today} /> : <Loading />}
    </Screen>
  )
}

/** Three grey cards while the account is read. */
function Loading() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[110, 200, 230].map((height) => (
        <View
          key={height}
          style={{
            height,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}

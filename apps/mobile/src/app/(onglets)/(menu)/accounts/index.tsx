import { balanceOnlyAccounts } from '@capi/shared/account-values'
import {
  investmentRows,
  isInvestmentType,
  listItem,
} from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { formatCents } from '@capi/shared/money'
import { moduleOfAccountType } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Landmark, LineChart, PencilLine, Plus } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { AskRow } from '#/assistants/AskRow'
import { AccountLine } from '#/accounts/AccountLine'
import { InvestmentsTop, LeftOut } from '#/accounts/InvestmentsTop'
import { archivedAccountsQuery } from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, investmentsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'

const sum = (accounts: AccountDto[]) =>
  accounts.reduce((total, account) => total + (account.balanceCents ?? 0), 0)

/**
 * Patrimoine: every open account, the cash apart from the investments, each
 * a card with its value and how recent it is, then the archived ones. The
 * crypto accounts are one row, which opens Crypto (#713).
 */
export default function Accounts() {
  const isOn = useModules()
  const accounts = useQuery(accountsQuery)
  const summary = useQuery({
    ...investmentsQuery,
    enabled: isOn('investments'),
  })
  const archived = useQuery(archivedAccountsQuery)
  // `?soldes=1` (« À faire », a notification): « Mes soldes » over the page,
  // once; the address then forgets it, so coming back does not open it again.
  const { soldes } = useLocalSearchParams<{ soldes?: string }>()
  useEffect(() => {
    if (soldes !== '1' && soldes !== 'true') return
    router.setParams({ soldes: undefined })
    router.push('/soldes')
  }, [soldes])
  // An account of a module switched off leaves; its value counts (#983).
  const shown = (rows: AccountDto[] | undefined) =>
    (rows ?? []).filter(({ type }) => {
      const module = moduleOfAccountType(type)
      return !module || isOn(module)
    })

  const header = (
    <PageHeader
      title="Patrimoine"
      icon={Landmark}
      back={{ label: 'Menu', href: '/menu' }}
    />
  )
  if (accounts.isError && !accounts.data)
    return (
      <LoadError
        error={accounts.error}
        busy={accounts.isFetching}
        onRetry={() => void accounts.refetch()}
      />
    )
  if (!accounts.data)
    return (
      <Screen>
        {header}
        <Loading />
      </Screen>
    )
  if (accounts.data.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState icon={Landmark} title="Pas encore de compte">
          <Button
            icon={Plus}
            label="Ajouter un compte"
            onPress={() => {
              haptic.open()
              router.push('/compte')
            }}
          />
        </EmptyState>
      </Screen>
    )

  const list = shown(accounts.data)
  const cash = list.filter(({ type }) => !isInvestmentType(type))
  const investments = list.filter(({ type }) => isInvestmentType(type))
  const byId = new Map(summary.data?.accounts.map((row) => [row.id, row]))
  const totals = summary.data?.totals
  return (
    <Screen>
      {header}
      {cash.length > 0 && (
        <Section
          title="Liquidités"
          end={<Total cents={sum(cash)} />}
          rows={cash.map((account) => listItem(account))}
        />
      )}
      {investments.length > 0 && (
        <Section
          title="Investissements"
          end={totals && <LeftOut totals={totals} />}
          top={
            <InvestmentsTop
              totalCents={totals?.valueCents ?? sum(investments)}
              totals={totals}
            />
          }
          rows={investmentRows(
            investments.map((account) =>
              listItem(account, byId.get(account.id)),
            ),
          )}
        />
      )}
      {investments.length > 0 && (
        <AskRow phrase="investments" title="Mettre à jour avec l’IA" />
      )}
      <Section
        title="Archivés"
        rows={shown(archived.data).map((account) => listItem(account))}
      />
      <Button
        kind="quiet"
        icon={Plus}
        label="Ajouter un compte"
        onPress={() => {
          haptic.open()
          router.push('/compte')
        }}
      />
      {balanceOnlyAccounts(accounts.data).length > 0 && (
        <Button
          kind="quiet"
          icon={PencilLine}
          label="Mes soldes"
          onPress={() => {
            haptic.open()
            router.push('/soldes')
          }}
        />
      )}
      <Button
        kind="quiet"
        icon={LineChart}
        label="Patrimoine net"
        onPress={() => {
          haptic.open()
          router.push('/net-worth')
        }}
      />
    </Screen>
  )
}

/** A section of the page: its name, what heads it, a card per account. */
function Section({
  title,
  end,
  top,
  rows,
}: {
  title: string
  end?: ReactNode
  top?: ReactNode
  rows: AccountListItem[]
}) {
  if (rows.length === 0) return null
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle end={end}>{title}</SectionTitle>
      {top}
      <View style={{ gap: 11, marginTop: top ? 6 : 0 }}>
        {rows.map((account) => (
          <AccountLine key={account.id} account={account} />
        ))}
      </View>
    </View>
  )
}

/** A section's total, level with its title. */
function Total({ cents }: { cents: number }) {
  return (
    <T
      weight={600}
      tabular
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
      accessibilityLabel={`Total ${formatCents(cents)}`}
    >
      {formatCents(cents)}
    </T>
  )
}

/** Two grey cards while the accounts are read. */
function Loading() {
  const theme = useTheme()
  return (
    <View accessibilityLabel="Chargement" style={{ gap: 12 }}>
      {[0, 1].map((key) => (
        <View
          key={key}
          style={{
            height: 150,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}

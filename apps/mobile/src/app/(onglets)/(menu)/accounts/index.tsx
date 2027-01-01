import { balanceOnlyAccounts } from '@capi/shared/account-values'
import {
  investmentRows,
  isInvestmentType,
  listItem,
} from '@capi/shared/accounts'
import type { AccountListItem } from '@capi/shared/accounts'
import { moduleOfAccountType } from '@capi/shared/modules'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Landmark, LineChart, PencilLine, Plus } from 'lucide-react-native'
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { AskKey } from '#/assistants/AskRow'
import { AccountLine } from '#/accounts/AccountLine'
import { SectionTop } from '#/accounts/SectionTop'
import { archivedAccountsQuery } from '#/accounts/queries'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { accountsQuery, investmentsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { radii } from '#/lib/tokens'

const sum = (accounts: AccountDto[]) =>
  accounts.reduce((total, account) => total + (account.balanceCents ?? 0), 0)

/**
 * Patrimoine: every open account, the cash apart from the investments, each
 * a card with its value and how recent it is, then the archived ones. The
 * crypto accounts are one row, which opens Crypto (#713).
 */
export default function Accounts() {
  const isOn = useModules()
  const theme = useTheme()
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

  const create = () => {
    haptic.open()
    router.push('/compte')
  }
  const none = accounts.data?.length === 0
  const header = (
    <PageHeader
      title="Patrimoine"
      icon={Landmark}
      back={{ label: 'Menu', href: '/menu' }}
      // Without an account the page has its own key.
      main={none ? undefined : { label: 'Ajouter un compte', onPress: create }}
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
  if (none)
    return (
      <Screen>
        {header}
        <EmptyState icon={Landmark} title="Pas encore de compte">
          <Button icon={Plus} label="Ajouter un compte" onPress={create} />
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
          color={theme.primary}
          totalCents={sum(cash)}
          rows={cash.map((account) => listItem(account))}
        />
      )}
      {investments.length > 0 && (
        <Section
          title="Investissements"
          color={theme.chart7}
          totalCents={totals?.valueCents ?? sum(investments)}
          gainCents={totals?.gainCents}
          end={<AskKey phrase="investments" label="Mettre à jour avec l’IA" />}
          rows={investmentRows(
            investments.map((account) =>
              listItem(account, byId.get(account.id)),
            ),
          )}
        />
      )}
      <Section
        title="Archivés"
        rows={shown(archived.data).map((account) => listItem(account))}
      />
      <PageEnd>
        {balanceOnlyAccounts(accounts.data).length > 0 && (
          <Button
            kind="card"
            icon={PencilLine}
            label="Mes soldes"
            onPress={() => {
              haptic.open()
              router.push('/soldes')
            }}
          />
        )}
        <Button
          kind="card"
          icon={LineChart}
          label="Patrimoine net"
          onPress={() => {
            haptic.open()
            router.push('/net-worth')
          }}
        />
      </PageEnd>
    </Screen>
  )
}

/**
 * A section of the page: its name, its gauge and total when it has one
 * (the archived accounts have none), a card per account.
 */
function Section({
  title,
  color,
  totalCents,
  gainCents,
  end,
  rows,
}: {
  title: string
  /** With it the section opens with its gauge. */
  color?: string
  totalCents?: number
  gainCents?: number | null
  /** A small key at the end of the title. */
  end?: ReactNode
  rows: AccountListItem[]
}) {
  if (rows.length === 0) return null
  return (
    <View style={{ gap: 6 }}>
      <SectionTitle end={end}>{title}</SectionTitle>
      {color !== undefined && totalCents !== undefined && (
        <SectionTop
          title={title}
          color={color}
          totalCents={totalCents}
          accounts={rows}
          gainCents={gainCents}
        />
      )}
      <View style={{ gap: 11 }}>
        {rows.map((account) => (
          <AccountLine key={account.id} account={account} />
        ))}
      </View>
    </View>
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
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      ))}
    </View>
  )
}

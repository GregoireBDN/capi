import { currentDay } from '@capi/shared/calendar'
import { coverageMonths, groupByAccount } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { FileUp } from 'lucide-react-native'
import { View } from 'react-native'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { AccountImports } from '#/statements/AccountImports'
import { Gaps, ImportedMonths, StatusPill } from '#/statements/AccountMonths'
import { AddFiles } from '#/statements/AddFiles'
import { importsQuery, takesImports } from '#/statements/queries'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'

/**
 * One account's statements, a page of its own under Relevés (the owner's
 * « Une ligne par compte », 2026-12-26, as on the web): « Ajouter un
 * relevé » for this account, its twelve months on the page itself with its
 * state as a pill, the days where its balances do not follow on, then each
 * import with « Annuler ».
 */
export default function AccountStatements() {
  const theme = useTheme()
  const { accountId } = useLocalSearchParams<{ accountId: string }>()
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const account = accounts.data?.find(({ id }) => id === accountId)
  const header = (
    <PageHeader
      title={account?.name ?? 'Relevés'}
      subtitle={account?.institution ?? undefined}
      icon={account ? ACCOUNT_ICONS[account.type].icon : FileUp}
      back={{ label: 'Relevés', href: '/import' }}
    />
  )
  const failed = accounts.isError ? accounts : history.isError ? history : null
  if (failed && !(accounts.data && history.data))
    return (
      <LoadError
        error={failed.error}
        busy={failed.isFetching}
        onRetry={() => void failed.refetch()}
      />
    )
  if (!accounts.data || !history.data)
    return (
      <Screen>
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 320,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const today = currentDay()
  const group = groupByAccount(
    account ? [account] : [],
    history.data.filter((item) => item.accountId === accountId),
  ).at(0)
  if (!group) return <Screen>{header}</Screen>
  const bank = accounts.data.filter(takesImports)
  return (
    <Screen>
      {header}
      {bank.some(({ id }) => id === group.id) && (
        <AddFiles accounts={bank} accountId={group.id} />
      )}
      <View style={{ gap: 14 }}>
        <SectionTitle end={<StatusPill group={group} today={today} />}>
          Mois
        </SectionTitle>
        <ImportedMonths months={coverageMonths(group.imports, today)} />
        <Gaps group={group} today={today} />
      </View>
      <View style={{ gap: 11 }}>
        <SectionTitle>Imports</SectionTitle>
        <AccountImports group={group} today={today} />
      </View>
    </Screen>
  )
}

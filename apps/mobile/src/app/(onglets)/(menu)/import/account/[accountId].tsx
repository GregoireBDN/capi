import { currentDay } from '@capi/shared/calendar'
import { accountTileTone } from '@capi/shared/page-tile'
import { coverageMonths, groupByAccount } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { FileUp } from 'lucide-react-native'
import { View } from 'react-native'
import type { AccountDto } from '#/api/types.gen'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { accountsQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { AccountImports } from '#/statements/AccountImports'
import { Gaps, ImportedMonths } from '#/statements/AccountMonths'
import {
  AddFiles,
  NextStepsRow,
  useAddFiles,
  useFileAlone,
} from '#/statements/AddFiles'
import { importsQuery, takesImports } from '#/statements/queries'
import { StepCard } from '#/statements/StepCard'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { radii } from '#/lib/tokens'

/** The account's name and tile, « Relevés » until it is known. */
function Head({ account }: { account?: AccountDto }) {
  const theme = useTheme()
  return (
    <PageHeader
      title={account?.name ?? 'Relevés'}
      subtitle={account?.institution ?? undefined}
      icon={account ? ACCOUNT_ICONS[account.type].icon : FileUp}
      color={account && theme[accountTileTone(account.type)]}
      back={{ label: 'Relevés', href: '/import' }}
    />
  )
}

/**
 * One account's statements, a page of its own under Relevés (the owner's
 * « Une ligne par compte », 2026-12-26, as on the web): its twelve months on
 * the page itself, the days where its balances do
 * not follow on, each import with « Annuler », and « Ajouter un relevé » for
 * this account above the tab bar.
 */
export default function AccountStatements() {
  const theme = useTheme()
  const { accountId } = useLocalSearchParams<{ accountId: string }>()
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const alone = useFileAlone()
  const account = accounts.data?.find(({ id }) => id === accountId)
  const header = <Head account={account} />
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
            borderRadius: radii.card,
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
  if (alone)
    return (
      <Screen fill>
        {header}
        <StepCard list={alone} accounts={bank} alone />
      </Screen>
    )
  return (
    <Screen>
      {header}
      <NextStepsRow />
      <View style={{ gap: 14 }}>
        <SectionTitle>Mois</SectionTitle>
        <ImportedMonths months={coverageMonths(group.imports, today)} />
        <Gaps group={group} today={today} />
      </View>
      <View style={{ gap: 11 }}>
        <SectionTitle>Imports</SectionTitle>
        <AccountImports group={group} today={today} />
      </View>
      {bank.some(({ id }) => id === group.id) && (
        <AddHere accounts={bank} accountId={group.id} />
      )}
    </Screen>
  )
}

function AddHere(page: { accounts: AccountDto[]; accountId: string }) {
  const files = useAddFiles(page.accounts, page.accountId)
  return <AddFiles {...page} files={files} />
}

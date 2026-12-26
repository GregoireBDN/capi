import { currentDay } from '@capi/shared/calendar'
import { groupByAccount } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileUp, Info, Landmark, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AskRow } from '#/assistants/AskRow'
import { haptic } from '#/lib/haptics'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { AccountCard } from '#/statements/AccountCard'
import { AddFiles } from '#/statements/AddFiles'
import { importsQuery, takesImports } from '#/statements/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Row } from '#/ui/Row'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/**
 * Relevés (#540, #1277): a bank export or a statement added from the
 * phone's files, read by the server and shown as a preview before anything
 * is written; then each bank account with the months its imports cover.
 * `?account=` (from an account's page) picks that account and lists it
 * first.
 */
export default function Statements() {
  const theme = useTheme()
  const { account } = useLocalSearchParams<{ account?: string }>()
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const header = (
    <PageHeader
      title="Relevés"
      icon={FileUp}
      back={
        account
          ? { label: 'Patrimoine', href: '/accounts' }
          : { label: 'Menu', href: '/menu' }
      }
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
  const bank = accounts.data.filter(takesImports)
  if (bank.length === 0)
    return (
      <Screen>
        {header}
        <EmptyState
          icon={Landmark}
          title="Pas encore de compte bancaire"
          note="Un compte courant ou un livret reçoit tes relevés"
        >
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
  const today = currentDay()
  return (
    <Screen>
      {header}
      <AddFiles accounts={bank} defaultAccountId={account} />
      <View style={{ gap: 11 }}>
        <SectionTitle>Comptes</SectionTitle>
        {/* Each account's months sit on the page: room between two accounts. */}
        <View style={{ gap: 28 }}>
          {groupByAccount(bank, history.data, account).map((group) => (
            <AccountCard
              key={group.id}
              group={group}
              today={today}
              onOpen={() => {
                haptic.open()
                router.push({
                  pathname: '/imports',
                  params: { account: group.id },
                })
              }}
            />
          ))}
        </View>
      </View>
      <AskRow phrase="import-pdf" title="Lire un PDF avec l’IA" />
      <HowItWorks />
    </Screen>
  )
}

/**
 * What the page would say in sentences, folded under its last block: the
 * formats, the preview before anything is written, what undoing does.
 */
function HowItWorks() {
  const theme = useTheme()
  const assistant = useModules()('assistant')
  const [open, setOpen] = useState(false)
  const lines = [
    'L’export CSV de la banque, le format standard ou le relevé PDF du CIC, lus sur le serveur. Plusieurs à la fois, 5 Mo chacun.',
    ...(assistant
      ? ['Un PDF que Capi ne sait pas lire passe par Claude.']
      : []),
    'Rien n’est enregistré avant « Valider » ; les doublons sont écartés.',
    'Annuler un import supprime ses opérations et remet les saisies qu’il avait remplacées.',
  ]
  return (
    <Card>
      <Row
        leading={<Info size={22} color={theme.muted} />}
        title="Comment ça marche"
        open={open}
        onPress={() => {
          haptic.key()
          setOpen(!open)
        }}
      />
      {open && (
        <View style={{ gap: 10, paddingHorizontal: 16, paddingBottom: 16 }}>
          {lines.map((line) => (
            <T key={line} size={16.5} color={theme.muted}>
              {line}
            </T>
          ))}
        </View>
      )}
    </Card>
  )
}

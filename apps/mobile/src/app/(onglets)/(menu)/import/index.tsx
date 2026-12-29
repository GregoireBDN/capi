import { currentDay } from '@capi/shared/calendar'
import { groupByAccount } from '@capi/shared/statements'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FileUp, Info, Landmark, Plus } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AskRow } from '#/assistants/AskRow'
import { haptic } from '#/lib/haptics'
import { openImports } from '#/accounts/open'
import { AnotherBank, BankSection } from '#/bank/BankSection'
import { accountsQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { AccountLines } from '#/statements/AccountLines'
import { AddFiles } from '#/statements/AddFiles'
import { importsQuery, takesImports } from '#/statements/queries'
import { SavedFormatsRow } from '#/statements/SavedFormatsRow'
import { SharedTray } from '#/statements/SharedTray'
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
 * is written, under the banks connected (#1502, the owner's « Carte banque
 * en haut »); then one line per bank account (the owner's « Une ligne par
 * compte », 2026-12-26), which opens the account's page of Relevés.
 */
export default function Statements() {
  const theme = useTheme()
  const accounts = useQuery(accountsQuery)
  const history = useQuery(importsQuery)
  const header = (
    <PageHeader
      title="Relevés"
      icon={FileUp}
      back={{ label: 'Menu', href: '/menu' }}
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
  return (
    <Screen>
      {header}
      <SharedTray accounts={bank} />
      <BankSection />
      <AddFiles accounts={bank} />
      <View style={{ gap: 11 }}>
        <SectionTitle>Comptes</SectionTitle>
        <AccountLines
          groups={groupByAccount(bank, history.data)}
          today={currentDay()}
          onOpen={openImports}
        />
      </View>
      <AskRow phrase="import-pdf" title="Lire un PDF avec l’IA" />
      <SavedFormatsRow />
      <HowItWorks />
      <AnotherBank />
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
    'Un autre CSV demande ses colonnes une fois : son format est retenu.',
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

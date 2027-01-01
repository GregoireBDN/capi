import { personLines } from '@capi/shared/owed'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { Check, ReceiptText, Users, UsersRound } from 'lucide-react-native'
import { View } from 'react-native'
import { LinkRequestCard } from '#/owed/Linked'
import { openPage } from '#/owed/open'
import { PersonCard } from '#/owed/PersonCard'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { owedQuery, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { radii } from '#/lib/tokens'

/** « Quelqu’un a payé pour moi »: the « + » panel, on who paid (#1270). */
function addPaidForMe() {
  haptic.open()
  router.push({ pathname: '/ajouter', params: { paidBy: 'other' } })
}

/**
 * « Remboursements » (#359; the owner's « A · Balance », #1070): one
 * card per person with where they stand both ways as one signed figure and
 * their shared charges to come beside it, everything entered counted
 * (#1230); the people all settled below. Outside the net worth.
 */
export default function Owed() {
  const off = moduleOff('/owed', useModules())
  return off ? <ToCome path="/owed" /> : <People />
}

function People() {
  const theme = useTheme()
  const query = useQuery(owedQuery)
  if (query.isError && !query.data)
    return (
      <LoadError
        error={query.error}
        busy={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    )
  const { open, settled } = query.data
    ? personLines(query.data)
    : { open: [], settled: [] }
  const nobody = open.length + settled.length === 0
  return (
    <Screen>
      <PageHeader
        title="Remboursements"
        icon={UsersRound}
        back={{ label: 'Menu', href: '/menu' }}
        // With nobody yet the page has its own key.
        main={
          nobody && query.data
            ? undefined
            : { label: 'Quelqu’un a payé pour moi', onPress: addPaidForMe }
        }
      />
      {(query.data?.linkRequests ?? []).map((request) => (
        <LinkRequestCard key={request.id} request={request} />
      ))}
      {!query.data && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {query.data && nobody && (
        <EmptyState
          icon={Check}
          title="Rien à régler avec personne"
          color={theme.good}
        >
          <Button
            label="Quelqu’un a payé pour moi"
            icon={ReceiptText}
            onPress={addPaidForMe}
          />
        </EmptyState>
      )}
      {open.length > 0 && (
        <View accessibilityLabel="Par personne" style={{ gap: 11 }}>
          {open.map((person) => (
            <PersonCard key={person.contactId} person={person} />
          ))}
        </View>
      )}
      {settled.length > 0 && (
        <View style={{ gap: 6 }}>
          <SectionTitle>Tout réglé</SectionTitle>
          <View style={{ gap: 11 }}>
            {settled.map((person) => (
              <PersonCard key={person.contactId} person={person} />
            ))}
          </View>
        </View>
      )}
      {query.data && (
        <PageEnd>
          <Button
            kind="card"
            label="Contacts"
            icon={Users}
            onPress={() => openPage('/owed/contacts')}
          />
        </PageEnd>
      )}
    </Screen>
  )
}

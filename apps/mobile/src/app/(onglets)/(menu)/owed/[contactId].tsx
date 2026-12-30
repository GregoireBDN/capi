import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Pencil, ReceiptText, UsersRound } from 'lucide-react-native'
import { View } from 'react-native'
import { useContactFuel } from '#/cars/queries'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { Automatic } from '#/owed/Automatic'
import { Ledger } from '#/owed/Ledger'
import { AskKey, LinkLine } from '#/owed/Linked'
import { Monthly } from '#/owed/Monthly'
import { PersonDisc } from '#/owed/PersonDisc'
import { openContact } from '#/owed/open'
import { contactOwedQuery } from '#/owed/queries'
import { Summary } from '#/owed/Summary'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { radii } from '#/lib/tokens'

const BACK = { label: 'Dépenses partagées', href: '/owed' } as const

/**
 * A person's page (#359; structure: the owner's « A · À régler d'abord »
 * with his « D · Les comptes », 2026-12-11; direction E, #1179): the
 * transfer to make as the picture sent to them, then « Les comptes », every
 * flow between them signed by month whose sum is what is left, what is
 * shared each month, and « Automatique ».
 */
export default function Person() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const off = moduleOff('/owed', useModules())
  return off ? <ToCome path="/owed" /> : <PersonPage contactId={contactId} />
}

function PersonPage({ contactId }: { contactId: string }) {
  const theme = useTheme()
  const query = useQuery(contactOwedQuery(contactId))
  const fuel = useContactFuel(contactId)
  if (query.isError && !query.data)
    return (
      <LoadError
        error={query.error}
        busy={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    )
  const data = query.data
  if (!data)
    return (
      <Screen>
        <PageHeader title="…" icon={UsersRound} back={BACK} />
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  const { contact } = data
  return (
    <Screen>
      <PageHeader
        title={contact.name}
        // Their disc is the way back, with the small « ‹ ».
        picture={
          <PersonDisc
            name={contact.name}
            size={54}
            linked={contact.link?.state === 'linked'}
          />
        }
        back={BACK}
      />
      <Summary data={data} />
      <AskKey contact={contact} />
      <Ledger data={data} fuelMonths={fuel.share ? fuel.months : undefined} />
      {data.sharedItems.length > 0 && (
        <Monthly
          name={contact.name}
          items={data.sharedItems}
          expected={data.expected}
        />
      )}
      <Automatic data={data} />
      <LinkLine contact={contact} />
      {contact.archivedAt === null && (
        <Button
          kind="quiet"
          label="Quelqu’un a payé pour moi"
          icon={ReceiptText}
          onPress={() => {
            haptic.open()
            router.push({
              pathname: '/ajouter',
              params: { payerId: contact.id, payerName: contact.name },
            })
          }}
        />
      )}
      <Button
        kind="quiet"
        label="Modifier le contact"
        icon={Pencil}
        onPress={() => openContact(contact.id)}
      />
    </Screen>
  )
}

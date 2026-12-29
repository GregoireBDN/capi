import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, UserPlus, Users } from 'lucide-react-native'
import { View } from 'react-native'
import type { ContactDto } from '#/api/types.gen'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { shortCents } from '#/owed/format'
import { openContact } from '#/owed/open'
import { PersonDisc } from '#/owed/PersonDisc'
import { everyContactQuery } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'

/** Where a contact stands, or the words of their bank labels. */
function under(contact: ContactDto): string {
  const owed = [
    contact.owedToMeCents > 0
      ? `vous doit ${shortCents(contact.owedToMeCents)}`
      : null,
    contact.iOweCents > 0
      ? `vous lui devez ${shortCents(contact.iOweCents)}`
      : null,
  ].filter(Boolean)
  if (owed.length > 0) return owed.join(' · ')
  return contact.matchLabels.length > 0
    ? `Virements : ${contact.matchLabels.join(', ')}`
    : 'Tout réglé'
}

/**
 * Contacts (#359, the web's Réglages › Contacts): the people money is
 * shared with, created on the fly where a share is entered. Each opens its
 * editor; the archived ones under their title.
 */
export default function Contacts() {
  const off = moduleOff('/owed', useModules())
  return off ? <ToCome path="/owed" /> : <List />
}

function List() {
  const theme = useTheme()
  const query = useQuery(everyContactQuery)
  if (query.isError && !query.data)
    return (
      <LoadError
        error={query.error}
        busy={query.isFetching}
        onRetry={() => void query.refetch()}
      />
    )
  const list = query.data ?? []
  const active = list.filter((contact) => !contact.archivedAt)
  const archived = list.filter((contact) => contact.archivedAt)
  return (
    <Screen>
      <PageHeader
        title="Contacts"
        icon={SETTING_ICONS.contacts}
        back={{ label: 'Dépenses partagées', href: '/owed' }}
      />
      {!query.data && (
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 190,
            borderRadius: 30,
            backgroundColor: theme.skeleton,
          }}
        />
      )}
      {query.data && list.length === 0 && (
        <EmptyState icon={Users} title="Pas encore de contact" />
      )}
      {active.length > 0 && <Rows contacts={active} />}
      {archived.length > 0 && (
        <View style={{ gap: 6 }}>
          <SectionTitle>Archivés</SectionTitle>
          <Rows contacts={archived} />
        </View>
      )}
      {query.data && (
        <Button
          kind="quiet"
          icon={UserPlus}
          label="Ajouter un contact"
          onPress={() => openContact()}
        />
      )}
    </Screen>
  )
}

function Rows({ contacts }: { contacts: readonly ContactDto[] }) {
  const theme = useTheme()
  return (
    <Card style={{ paddingVertical: 6, paddingHorizontal: 14 }}>
      {contacts.map((contact) => (
        <Press
          key={contact.id}
          sink={0.98}
          accessibilityLabel={`${contact.name}, ${under(contact)}`}
          onPress={() => openContact(contact.id)}
          style={{
            minHeight: 64,
            gap: 13,
            flexDirection: 'row',
            alignItems: 'center',
            opacity: contact.archivedAt ? 0.6 : 1,
          }}
        >
          <PersonDisc
            name={contact.name}
            size={40}
            linked={contact.link?.state === 'linked'}
          />
          <View style={{ flex: 1 }}>
            <T weight={500} numberOfLines={1}>
              {contact.name}
            </T>
            <T size={15} color={theme.muted} numberOfLines={1}>
              {under(contact)}
            </T>
          </View>
          <ChevronRight size={20} color={theme.muted} />
        </Press>
      ))}
    </Card>
  )
}

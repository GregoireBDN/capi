import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { Check, UserPlus, Users } from 'lucide-react-native'
import { View } from 'react-native'
import type { ContactDto } from '#/api/types.gen'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { shortCents } from '#/owed/format'
import { OnCapi } from '#/owed/OnCapi'
import { openContact } from '#/owed/open'
import { PersonDisc } from '#/owed/PersonDisc'
import { everyContactQuery } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T, TIGHT_TEXT } from '#/ui/T'

/** Where a contact stands, both ways, for VoiceOver. */
function spoken(contact: ContactDto): string {
  const owed = [
    contact.link?.state === 'linked' ? 'sur Capi' : null,
    contact.owedToMeCents > 0
      ? `vous doit ${shortCents(contact.owedToMeCents)}`
      : null,
    contact.iOweCents > 0
      ? `vous lui devez ${shortCents(contact.iOweCents)}`
      : null,
  ].filter(Boolean)
  return `${contact.name}, ${owed.join(', ') || 'tout réglé'}`
}

/**
 * Contacts (#359, the web's Réglages › Contacts): the people money is
 * shared with, created on the fly where a share is entered, a card each
 * (#1783, the owner's « Une carte par personne »). Each opens its editor;
 * the archived ones under their title.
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
  return (
    <View style={{ gap: 12 }}>
      {contacts.map((contact) => (
        <ContactCard key={contact.id} contact={contact} />
      ))}
    </View>
  )
}

/**
 * One contact in a card of their own: their disc, their name, « Sur Capi »
 * under it when linked, what is owed each way at the end.
 */
function ContactCard({ contact }: { contact: ContactDto }) {
  return (
    <Card style={{ borderRadius: 30, opacity: contact.archivedAt ? 0.6 : 1 }}>
      <Press
        sink={0.98}
        accessibilityLabel={spoken(contact)}
        onPress={() => openContact(contact.id)}
        style={{
          minHeight: 76,
          gap: 13,
          paddingVertical: 12,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <PersonDisc name={contact.name} size={48} />
        <View style={{ flex: 1, gap: 5, alignItems: 'flex-start' }}>
          <T weight={600} numberOfLines={1}>
            {contact.name}
          </T>
          {contact.link?.state === 'linked' && <OnCapi />}
        </View>
        <Figures contact={contact} />
      </Press>
    </Card>
  )
}

/** Green what they owe, orange what he owes them, a grey ✓ when even. */
function Figures({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const { owedToMeCents, iOweCents } = contact
  if (owedToMeCents <= 0 && iOweCents <= 0)
    return <Check size={19} color={theme.muted} strokeWidth={2.4} />
  const figure = (text: string, color: string) => (
    <T
      weight={700}
      tabular
      numberOfLines={1}
      maxFontSizeMultiplier={TIGHT_TEXT}
      color={color}
    >
      {text}
    </T>
  )
  return (
    <View style={{ alignItems: 'flex-end', gap: 1 }}>
      {owedToMeCents > 0 && figure(`+${shortCents(owedToMeCents)}`, theme.good)}
      {iOweCents > 0 && figure(`−${shortCents(iOweCents)}`, theme.amber)}
    </View>
  )
}

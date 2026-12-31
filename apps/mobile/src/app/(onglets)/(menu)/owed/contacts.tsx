import { SETTING_ICONS } from '#/settings/setting-pages'
import { useQuery } from '@tanstack/react-query'
import { wordsCount } from '@capi/shared/people'
import { splitText, WHOLE_BPS } from '@capi/shared/usual-share'
import {
  ArrowDownLeft,
  ChevronRight,
  Link2,
  Pencil,
  PieChart,
  UserPlus,
  Users,
  Zap,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type { ContactDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { moduleOff } from '#/lib/pages'
import { useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { openContact, openLink, openUsualShare } from '#/owed/open'
import { PersonDisc } from '#/owed/PersonDisc'
import { everyContactQuery, setPayAhead } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { PalePill } from '#/ui/PalePill'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'
import { Toggle } from '#/ui/Toggle'
import { radii } from '#/lib/tokens'

/**
 * Contacts (#359, the web's Réglages › Contacts): the people money is
 * shared with, created on the fly where a share is entered, a card each
 * with their settings in it (#1783). Each opens its editor;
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
        back={{ label: 'Remboursements', href: '/owed' }}
      />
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

const ROW = {
  minHeight: 52,
  gap: 12,
  flexDirection: 'row',
  alignItems: 'center',
} as const

/** A setting's white icon on a solid tile, Réglages' own look. */
function Tile({ icon: Icon, color }: { icon: LucideIcon; color: string }) {
  return (
    <View
      style={{
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color,
      }}
    >
      <Icon size={17} color="#ffffff" strokeWidth={2.4} />
    </View>
  )
}

/**
 * One contact in a card of their own (#1783): a quiet, near-white head
 * (#1846) with their disc and name, which opens their editor, then what is set for them, changed where
 * it is read. A page of settings: never an amount. An archived contact
 * keeps its head alone.
 */
function ContactCard({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const archived = contact.archivedAt !== null
  return (
    <Card style={{ opacity: archived ? 0.6 : 1 }}>
      <Press
        sink={0.98}
        accessibilityLabel={`Modifier ${contact.name}`}
        onPress={() => openContact(contact.id)}
        style={{
          ...ROW,
          minHeight: 84,
          gap: 14,
          paddingHorizontal: 16,
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
          borderBottomLeftRadius: archived ? 30 : 0,
          borderBottomRightRadius: archived ? 30 : 0,
          backgroundColor: theme.head,
        }}
      >
        <PersonDisc name={contact.name} size={56} />
        <T size={22} weight={600} numberOfLines={1} style={{ flex: 1 }}>
          {contact.name}
        </T>
        {!archived && (
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.band,
            }}
          >
            <Pencil size={16} color={theme.primary} strokeWidth={2.2} />
          </View>
        )}
      </Press>
      {!archived && (
        <View style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
          <LinkRow contact={contact} />
          <UsualShareRow contact={contact} />
          <Press
            sink={0.98}
            accessibilityLabel={`Ses virements, ${wordsCount(contact.matchLabels)}`}
            onPress={() => openContact(contact.id)}
            style={ROW}
          >
            <Tile icon={ArrowDownLeft} color={theme.good} />
            <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
              Ses virements
            </T>
            <T size={16.5} color={theme.muted} numberOfLines={1}>
              {wordsCount(contact.matchLabels)}
            </T>
            <ChevronRight size={19} color={theme.muted} />
          </Press>
          <PayAheadRow contact={contact} />
        </View>
      )}
    </Card>
  )
}

/** « Sur Capi »: « Relié », the request waiting, or the key that asks. */
function LinkRow({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const state = contact.link?.state
  return (
    <View style={ROW}>
      <Tile icon={Link2} color={theme.primary} />
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        Sur Capi
      </T>
      {state === 'linked' && (
        <T weight={600} color={theme.primary}>
          Relié
        </T>
      )}
      {state === 'asked' && <T color={theme.muted}>En attente</T>}
      {!state && (
        <PalePill
          word="Relier"
          label={`Relier ${contact.name} à son compte Capi`}
          onPress={() => openLink(contact.id)}
        />
      )}
    </View>
  )
}

/** « Partage habituel » (#1879): « 60-40 », its page a tap away. */
function UsualShareRow({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const bps = contact.usualShareBps
  const split = splitText(WHOLE_BPS - bps, [{ bps }])
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Partage habituel avec ${contact.name}, ${split}`}
      onPress={() => openUsualShare(contact.id)}
      style={ROW}
    >
      <Tile icon={PieChart} color={theme.chart7} />
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        Partage
      </T>
      <T size={16.5} color={theme.muted} numberOfLines={1}>
        {split}
      </T>
      <ChevronRight size={19} color={theme.muted} />
    </Press>
  )
}

/** « Régler d’avance » (#1070), turned on and off where it is read. */
function PayAheadRow({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  // What was just tapped, until the list is read again.
  const [asked, setAsked] = useState<boolean | null>(null)
  function flip(next: boolean) {
    setAsked(next)
    setPayAhead(contact.id, next)
      .then(
        () =>
          toast({
            text: next
              ? `Règlement d’avance activé · ${contact.name}`
              : `Règlement d’avance arrêté · ${contact.name}`,
          }),
        (error: unknown) => {
          haptic.refused()
          toastFailed(saveFailure(error))
        },
      )
      .finally(() => setAsked(null))
  }
  return (
    <View style={ROW}>
      <Tile icon={Zap} color={theme.chart2} />
      <T weight={500} numberOfLines={1} style={{ flex: 1 }}>
        Régler d’avance
      </T>
      <Toggle
        label="Régler d’avance"
        value={asked ?? contact.alwaysPayAhead}
        disabled={asked !== null}
        onChange={flip}
      />
    </View>
  )
}

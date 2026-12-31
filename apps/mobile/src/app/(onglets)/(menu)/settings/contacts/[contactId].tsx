import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Users } from 'lucide-react-native'
import { View } from 'react-native'
import {
  itemsSharedWith,
  roomForUsual,
  sharedWith,
  WHOLE_BPS,
} from '@capi/shared/usual-share'
import { useTapSaved } from '#/amount/use-tap-saved'
import type { ContactDto, SharedCategoryDto } from '#/api/types.gen'
import { categoryIcon } from '#/lib/icons'
import { moduleOff } from '#/lib/pages'
import { refreshAll, useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ToCome } from '#/nav/ToCome'
import { categorySharesQuery } from '#/owed/category-shares'
import { openCategoryShare } from '#/owed/open'
import { PartFigure } from '#/owed/PartFigure'
import { PersonDisc } from '#/owed/PersonDisc'
import { everyContactQuery, updateContact } from '#/owed/queries'
import { Mark } from '#/subscriptions/Mark'
import { itemsQuery } from '#/subscriptions/queries'
import { toneOf } from '#/subscriptions/sections'
import { AddPill } from '#/ui/AddPill'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { ShareRows } from '#/usual-share/ShareRows'

const BACK = { label: 'Contacts', href: '/owed/contacts' } as const

/**
 * Contacts › « Partage habituel » (#1879, the owner's « 60-40 sur toutes les
 * dépenses de courses »): someone's usual part, the categories always shared
 * with them and the subscriptions they share. The web's page of the same
 * address; a page of settings: never an amount.
 */
export default function UsualShare() {
  const off = moduleOff('/owed', useModules())
  return off ? <ToCome path="/owed" /> : <Page />
}

function Page() {
  const { contactId } = useLocalSearchParams<{ contactId: string }>()
  const theme = useTheme()
  const contacts = useQuery(everyContactQuery)
  const shares = useQuery(categorySharesQuery)
  const contact = contacts.data?.find(({ id }) => id === contactId)
  const failed = [contacts, shares].find((query) => query.isError)
  if (failed && !(contact && shares.data))
    return (
      <LoadError
        error={failed.error}
        busy={failed.isFetching}
        onRetry={() => void failed.refetch()}
      />
    )
  if (!contact || !shares.data) {
    const gone = contacts.data !== undefined && !contact
    return (
      <Screen>
        <PageHeader title={contact?.name ?? 'Contact'} back={BACK} />
        {gone ? (
          <EmptyState icon={Users} title="Contact introuvable" />
        ) : (
          <View
            accessibilityLabel="Chargement"
            style={{
              height: 190,
              borderRadius: radii.card,
              backgroundColor: theme.skeleton,
            }}
          />
        )}
      </Screen>
    )
  }
  return (
    <Screen>
      <PageHeader
        title={contact.name}
        subtitle="Partage habituel"
        picture={<PersonDisc name={contact.name} size={54} />}
        back={BACK}
      />
      <UsualPart contact={contact} shares={shares.data} />
      <Categories contact={contact} shares={shares.data} />
      <Subscriptions contact={contact} />
    </Screen>
  )
}

interface SectionProps {
  contact: ContactDto
  shares: readonly SharedCategoryDto[]
}

/** Their usual part, kept as it is tapped: what is shared next starts at it. */
function UsualPart({ contact, shares }: SectionProps) {
  const theme = useTheme()
  const { value, set } = useTapSaved(
    contact.usualShareBps,
    async (usualShareBps) => {
      await updateContact(contact.id, { usualShareBps })
      await refreshAll()
    },
  )
  return (
    <Card style={{ paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 }}>
      <T
        size={16.5}
        weight={500}
        color={theme.muted}
        style={{ textAlign: 'center' }}
      >
        Part de {contact.name}
      </T>
      <PartFigure
        name={contact.name}
        bps={value}
        max={roomForUsual(shares, contact.id)}
        onChange={set}
      />
    </Card>
  )
}

/** « Toujours partagé »: the categories whose expenses are all shared. */
function Categories({ contact, shares }: SectionProps) {
  const theme = useTheme()
  const theirs = sharedWith(shares, contact.id)
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle
        end={
          contact.archivedAt === null && (
            <AddPill
              label="Partager une catégorie"
              onPress={() => openCategoryShare(contact.id)}
            />
          )
        }
      >
        Toujours partagé
      </SectionTitle>
      {theirs.length > 0 ? (
        <ShareRows
          rows={theirs.map(({ category, ownBps, parts }) => ({
            id: category.id,
            icon: (
              <Disc icon={categoryIcon(category.icon)} color={category.color} />
            ),
            name: category.name,
            ownBps,
            parts,
            onOpen: () => openCategoryShare(contact.id, category.id),
          }))}
        />
      ) : (
        <T size={16.5} color={theme.muted} style={{ paddingHorizontal: 5 }}>
          Ajoute une catégorie, comme les courses
        </T>
      )}
    </View>
  )
}

/** The subscriptions shared with them on their own, set in Abonnements. */
function Subscriptions({ contact }: { contact: ContactDto }) {
  const theme = useTheme()
  const on = useModules()('subscriptions')
  const list = useQuery({ ...itemsQuery, enabled: on })
  const items = itemsSharedWith(list.data ?? [], contact.id)
  if (items.length === 0) return null
  return (
    <View style={{ gap: 8 }}>
      <SectionTitle>Abonnements</SectionTitle>
      <ShareRows
        rows={items.map(({ item, bps }) => ({
          id: item.id,
          icon: <Mark item={item} color={theme[toneOf(item)]} size={36} />,
          name: item.name,
          ownBps: WHOLE_BPS - bps,
          parts: [{ bps }],
          onOpen: () =>
            router.push({
              pathname: '/abonnement',
              params: { id: item.id, on: 'share' },
            }),
        }))}
      />
    </View>
  )
}

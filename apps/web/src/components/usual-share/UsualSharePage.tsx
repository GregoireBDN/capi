import { EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { useState } from 'react'
import type { ContactDto, SharedCategoryDto } from '#/api/types.gen'
import { currentDay } from '@capi/shared/calendar'
import {
  itemsSharedWith,
  sharedWith,
  takenCategories,
  WHOLE_BPS,
} from '@capi/shared/usual-share'
import { PageHeader } from '#/components/app-shell'
import { CategoryAvatar, CategoryPickerSheet } from '#/components/categories'
import {
  categorySharesQuery,
  ContactCharges,
  contactsQuery,
  ContactTile,
} from '#/components/owed'
import { AddPill, SectionTitle } from '#/components/shared'
import {
  markColor,
  SubscriptionMark,
  useItemPanels,
  useRecurringList,
} from '#/components/subscriptions'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { CategoryShareSheet } from './CategoryShareSheet'
import type { CategoryShareTarget } from './CategoryShareSheet'
import { ShareRows } from './ShareRows'

const CONTACTS = { label: 'Contacts', to: ROUTES.settingsContacts } as const

/**
 * Réglages › Contacts › « Partage habituel » (#1879, the owner's « 60-40 sur
 * toutes les dépenses de courses »): the categories always shared with someone, each
 * at its own part, the subscriptions they share and the charges they pay. A
 * page of settings: never an amount.
 */
export function UsualSharePage({
  contactId,
  fromOwed = false,
}: {
  contactId: string
  /** Opened from their page in « Remboursements »: ‹ leads back to it. */
  fromOwed?: boolean
}) {
  const contacts = useQuery(contactsQuery(true))
  const shares = useQuery(categorySharesQuery)
  const contact = contacts.data?.find(({ id }) => id === contactId)
  const back = fromOwed
    ? { label: 'Remboursements', to: ROUTES.owedContact, params: { contactId } }
    : CONTACTS
  if (!contact || !shares.data) {
    const gone = contacts.data !== undefined && !contact
    return (
      <div className="@container space-y-6">
        <PageHeader title={contact?.name ?? 'Contact'} back={back} />
        {gone ? (
          <EmptyState icon={<UsersIcon />} title="Contact introuvable" />
        ) : (
          <Skeleton className="h-48 w-full rounded-xl" />
        )}
      </div>
    )
  }
  return (
    <div className="@container space-y-6">
      <PageHeader
        title={contact.name}
        description="Partage habituel"
        back={back}
        leading={<ContactTile name={contact.name} />}
      />
      <Categories contact={contact} shares={shares.data} />
      <Subscriptions contact={contact} />
      <ContactCharges contact={contact} />
    </div>
  )
}

/** « Toujours partagé »: the categories whose expenses are all shared. */
function Categories({
  contact,
  shares,
}: {
  contact: ContactDto
  shares: readonly SharedCategoryDto[]
}) {
  const categories = useQuery(categoriesQuery)
  const [picking, setPicking] = useState(false)
  const [target, setTarget] = useState<CategoryShareTarget | null>(null)
  const theirs = sharedWith(shares, contact.id)
  return (
    <section aria-labelledby="always-shared" className="space-y-2">
      <SectionTitle
        id="always-shared"
        title="Toujours partagé"
        end={
          contact.archivedAt === null && (
            <AddPill
              label="Partager une catégorie"
              onClick={() => setPicking(true)}
            />
          )
        }
      />
      {theirs.length > 0 ? (
        <ShareRows
          label="Catégories partagées"
          rows={theirs.map((shared) => ({
            id: shared.category.id,
            icon: (
              <CategoryAvatar
                category={shared.category}
                className="size-[40px]"
              />
            ),
            name: shared.category.name,
            ownBps: shared.ownBps,
            parts: shared.parts,
            onOpen: () => setTarget({ category: shared.category, shared }),
          }))}
        />
      ) : (
        <p className="text-muted-foreground px-1 text-sm">
          Ajoutez les courses : chaque dépense sera partagée
        </p>
      )}
      <CategoryPickerSheet
        open={picking}
        onOpenChange={setPicking}
        title="Toujours partager"
        categories={categories.data ?? []}
        kinds={['expense']}
        exclude={takenCategories(shares, contact.id)}
        value={null}
        onPick={(id, category) =>
          setTarget({
            category,
            shared: shares.find((one) => one.category.id === id),
          })
        }
      />
      {target && (
        <CategoryShareSheet
          key={target.category.id}
          target={target}
          contact={contact}
          onClose={() => setTarget(null)}
        />
      )}
    </section>
  )
}

/** The subscriptions shared with them on their own, set in Abonnements. */
function Subscriptions({ contact }: { contact: ContactDto }) {
  const list = useRecurringList()
  const panels = useItemPanels(currentDay())
  const items = itemsSharedWith(list.data ?? [], contact.id)
  if (items.length === 0) return null
  return (
    <section aria-labelledby="shared-subscriptions" className="space-y-2">
      <SectionTitle id="shared-subscriptions" title="Abonnements" />
      <ShareRows
        label="Abonnements partagés"
        rows={items.map(({ item, bps }) => ({
          id: item.id,
          icon: (
            <SubscriptionMark
              name={item.name}
              icon={item.icon}
              color={markColor(item)}
            />
          ),
          name: item.name,
          ownBps: WHOLE_BPS - bps,
          parts: [{ bps }],
          onOpen: () => panels.onShare(item),
        }))}
      />
      {panels.panels}
    </section>
  )
}

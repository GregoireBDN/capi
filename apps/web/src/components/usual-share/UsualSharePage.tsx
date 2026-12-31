import { EmptyState, Skeleton } from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { UsersIcon } from 'lucide-react'
import { useState } from 'react'
import type { ContactDto, SharedCategoryDto } from '#/api/types.gen'
import { currentDay } from '@capi/shared/calendar'
import { sectionOf } from '@capi/shared/recurring'
import {
  chargeBps,
  roomForUsual,
  roomInCategory,
  sharedWith,
  WHOLE_BPS,
} from '@capi/shared/usual-share'
import { useTapSaved } from '#/components/amount'
import { PageHeader } from '#/components/app-shell'
import { CategoryAvatar, CategoryPickerSheet } from '#/components/categories'
import {
  afterOwedChanged,
  categorySharesQuery,
  contactsQuery,
  ContactTile,
  owedErrorMessage,
  PartFigure,
  updateContact,
} from '#/components/owed'
import { AddPill, SectionTitle } from '#/components/shared'
import {
  SECTION_COLORS,
  SubscriptionMark,
  useItemPanels,
  useRecurringList,
} from '#/components/subscriptions'
import { categoriesQuery } from '#/lib/queries'
import { ROUTES } from '#/lib/routes'
import { toast } from '#/lib/toast'
import { CategoryShareSheet } from './CategoryShareSheet'
import type { CategoryShareTarget } from './CategoryShareSheet'
import { ShareRows } from './ShareRows'

const BACK = { label: 'Contacts', to: ROUTES.settingsContacts } as const

/**
 * Réglages › Contacts › « Partage habituel » (#1879, the owner's « 60-40 sur
 * toutes les dépenses de courses »): someone's usual part, the categories
 * always shared with them and the subscriptions they share. A page of
 * settings: never an amount.
 */
export function UsualSharePage({ contactId }: { contactId: string }) {
  const contacts = useQuery(contactsQuery(true))
  const shares = useQuery(categorySharesQuery)
  const contact = contacts.data?.find(({ id }) => id === contactId)
  if (!contact || !shares.data) {
    const gone = contacts.data !== undefined && !contact
    return (
      <div className="@container space-y-6">
        <PageHeader title={contact?.name ?? 'Contact'} back={BACK} />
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
        back={BACK}
        leading={<ContactTile name={contact.name} />}
      />
      <UsualPart contact={contact} shares={shares.data} />
      <Categories contact={contact} shares={shares.data} />
      <Subscriptions contact={contact} />
    </div>
  )
}

interface SectionProps {
  contact: ContactDto
  shares: readonly SharedCategoryDto[]
}

/** Their usual part, kept as it is tapped: what is shared next starts at it. */
function UsualPart({ contact, shares }: SectionProps) {
  const queryClient = useQueryClient()
  const { value, set } = useTapSaved(
    contact.usualShareBps,
    (usualShareBps, onSettled) =>
      void updateContact(contact.id, { usualShareBps })
        .then(() => afterOwedChanged(queryClient))
        .catch((error: unknown) => toast.error(owedErrorMessage(error)))
        .finally(onSettled),
  )
  return (
    <section
      aria-label="Part habituelle"
      className="card-surface rounded-card p-3 pt-4"
    >
      <p className="text-muted-foreground text-center text-[15px] leading-tight font-medium">
        Part de {contact.name}
      </p>
      <PartFigure
        name={contact.name}
        bps={value}
        max={roomForUsual(shares, contact.id)}
        onChange={set}
      />
    </section>
  )
}

/** « Toujours partagé »: the categories whose expenses are all shared. */
function Categories({ contact, shares }: SectionProps) {
  const categories = useQuery(categoriesQuery)
  const [picking, setPicking] = useState(false)
  const [target, setTarget] = useState<CategoryShareTarget | null>(null)
  const theirs = sharedWith(shares, contact.id)
  // Already theirs, or wholly shared with others.
  const taken = shares
    .filter(
      (one) => theirs.includes(one) || roomInCategory(one, contact.id) <= 0,
    )
    .map(({ category }) => category.id)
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
          Ajoutez une catégorie, comme les courses
        </p>
      )}
      <CategoryPickerSheet
        open={picking}
        onOpenChange={setPicking}
        title="Toujours partager"
        categories={categories.data ?? []}
        kinds={['expense']}
        exclude={taken}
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
  const items = (list.data ?? []).filter(
    (item) =>
      item.status === 'confirmed' && item.share?.contactId === contact.id,
  )
  if (items.length === 0) return null
  return (
    <section aria-labelledby="shared-subscriptions" className="space-y-2">
      <SectionTitle id="shared-subscriptions" title="Abonnements" />
      <ShareRows
        label="Abonnements partagés"
        rows={items.map((item) => {
          const bps = chargeBps(item.share!, item.typicalAmountCents)
          return {
            id: item.id,
            icon: (
              <SubscriptionMark
                name={item.name}
                icon={item.icon}
                color={SECTION_COLORS[sectionOf(item)]}
              />
            ),
            name: item.name,
            ownBps: WHOLE_BPS - bps,
            parts: [{ bps }],
            onOpen: () => panels.onShare(item),
          }
        })}
      />
      {panels.panels}
    </section>
  )
}

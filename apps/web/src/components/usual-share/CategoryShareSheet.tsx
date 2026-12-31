import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  ContactDto,
  OwedCategoryDto,
  SharedCategoryDto,
} from '#/api/types.gen'
import {
  categoryPartsBody,
  partOfPerson,
  roomInCategory,
} from '@capi/shared/usual-share'
import { categoryIconComponent } from '#/components/categories'
import {
  afterOwedChanged,
  owedErrorMessage,
  PartFigure,
  shareCategory,
} from '#/components/owed'
import { HalfFormSheet, MoneyCard } from '#/components/sheets'
import { toast } from '#/lib/toast'

/** What the panel is about: a category, shared already or being added. */
export interface CategoryShareTarget {
  category: OwedCategoryDto
  shared?: SharedCategoryDto
}

/** Saves someone's part of a category (null: no part any more). */
function useCategoryPart(
  { category, shared }: CategoryShareTarget,
  contact: ContactDto,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (bps: number | null) =>
      shareCategory(category.id, {
        parts: categoryPartsBody(shared, contact, bps),
      }),
    onSuccess: async (_, bps) => {
      onDone()
      toast.success(
        bps === null
          ? `Partage arrêté · ${category.name}`
          : `Partage enregistré · ${category.name}, avec ${contact.name}`,
      )
      await afterOwedChanged(queryClient)
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
}

/**
 * A category always shared with someone (#1879): their part of every expense
 * filed in it, between − and + over the bar of who pays what. « Enregistrer »
 * keeps it, « Ne plus partager » stops it; the shares already made stay.
 */
export function CategoryShareSheet({
  target,
  contact,
  onClose,
}: {
  target: CategoryShareTarget
  contact: ContactDto
  onClose: () => void
}) {
  const { category, shared } = target
  const mine = shared && partOfPerson(shared, contact.id)
  const max = roomInCategory(shared, contact.id)
  const stored = mine?.bps ?? Math.min(contact.usualShareBps, max)
  const [bps, setBps] = useState(stored)
  const save = useCategoryPart(target, contact, onClose)
  const Icon = categoryIconComponent(category.icon)
  return (
    <HalfFormSheet
      open
      onClose={onClose}
      card
      title={category.name}
      description={`Part de ${contact.name} dans chaque dépense`}
      loading={save.isPending && save.variables !== null}
      disabled={save.isPending || (mine !== undefined && bps === stored)}
      unsaved={bps !== stored}
      onSubmit={() => save.mutate(bps)}
      second={
        mine && {
          icon: BanIcon,
          label: 'Ne plus partager',
          variant: 'danger',
          disabled: save.isPending,
          onClick: () => save.mutate(null),
        }
      }
    >
      <MoneyCard
        badge={{
          color: category.color ?? 'var(--primary)',
          children: <Icon aria-hidden strokeWidth={1.9} />,
        }}
        name={category.name}
        gesture={`Part de ${contact.name}`}
        facts={[
          // A part changed counts from the next expense on, never before.
          { label: 'Dès', value: mine ? 'la prochaine dépense' : 'ce mois-ci' },
        ]}
      >
        <PartFigure
          name={contact.name}
          bps={bps}
          others={(shared?.parts ?? [])
            .filter((part) => part.contactId !== contact.id)
            .map((part) => ({ name: part.contactName, bps: part.bps }))}
          max={max}
          onChange={setBps}
        />
      </MoneyCard>
    </HalfFormSheet>
  )
}

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { BanIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  ContactDto,
  OwedCategoryDto,
  SharedCategoryDto,
} from '#/api/types.gen'
import { categoryPartDraft, categoryPartsBody } from '@capi/shared/usual-share'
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
        parts: categoryPartsBody(shared, contact.id, bps),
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
  const part = categoryPartDraft(shared, contact)
  const [bps, setBps] = useState(part.start)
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
      disabled={save.isPending || (part.set && bps === part.start)}
      unsaved={bps !== part.start}
      onSubmit={() => save.mutate(bps)}
      second={
        part.set
          ? {
              icon: BanIcon,
              label: 'Ne plus partager',
              variant: 'danger',
              disabled: save.isPending,
              onClick: () => save.mutate(null),
            }
          : undefined
      }
    >
      <MoneyCard
        badge={{
          color: category.color ?? 'var(--primary)',
          children: <Icon aria-hidden strokeWidth={1.9} />,
        }}
        name={category.name}
        gesture={`Part de ${contact.name}`}
      >
        <PartFigure
          name={contact.name}
          bps={bps}
          others={part.others}
          max={part.max}
          onChange={setBps}
        />
        <p className="text-muted-foreground px-2 pt-2.5 text-center text-[15px] leading-tight font-medium">
          {part.words}
        </p>
      </MoneyCard>
    </HalfFormSheet>
  )
}

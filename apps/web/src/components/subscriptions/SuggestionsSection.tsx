import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheckIcon, ChevronDownIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { plural } from '#/lib/plural'
import { describeSchedule, formatChargeCount, HIGH_CONFIDENCE } from './format'
import {
  afterRecurringChanged,
  confirmedMessage,
  confirmRecurringItems,
  recurringErrorMessage,
  updateRecurringItem,
} from './queries'
import { BandCard, BandCount } from './BandCard'
import { DecisionRow, DecisionSheet } from './DecisionSheet'
import { RowAmount } from './RecurringRow'
import { SECTIONS } from './sections'

/** Suggestions shown before « + N autres ». */
const FIRST_SHOWN = 4

interface SuggestionsSectionProps {
  suggestions: RecurringItemDto[]
  today: string
  onEdit: (item: RecurringItemDto) => void
}

/**
 * Series the detector found since the last look (#545), in the « Nouveaux »
 * card (#1218): one short row each, a tap opening a summary to confirm or
 * ignore (never suggested again), « Tout voir » the editor (the owner,
 * 2026-12-19: a summary before deciding). « Tout confirmer » keeps the
 * high-confidence ones in one request. Detection runs after every import,
 * so there is nothing to start by hand here.
 */
export function SuggestionsSection({
  suggestions,
  today,
  onEdit,
}: SuggestionsSectionProps) {
  const queryClient = useQueryClient()
  const [showAll, setShowAll] = useState(false)
  const [open, setOpen] = useState<RecurringItemDto | null>(null)
  const confident = suggestions.filter((s) => s.confidence >= HIGH_CONFIDENCE)
  const shown = showAll ? suggestions : suggestions.slice(0, FIRST_SHOWN)
  const hidden = suggestions.length - shown.length

  const review = useMutation({
    mutationFn: ({
      item,
      status,
    }: {
      item: RecurringItemDto
      status: 'confirmed' | 'dismissed'
    }) => updateRecurringItem(item.id, { status }),
    onSuccess: async (item) => {
      toast.success(
        item.status === 'confirmed'
          ? confirmedMessage(item)
          : `${item.name} ignoré`,
      )
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const confirmAll = useMutation({
    mutationFn: () => confirmRecurringItems(confident.map((s) => s.id)),
    onSuccess: async ({ confirmedCount }) => {
      toast.success(
        `${plural(confirmedCount, 'élément confirmé', 'éléments confirmés')}`,
      )
      await afterRecurringChanged(queryClient)
    },
    onError: (error) => toast.error(recurringErrorMessage(error)),
  })

  const decide = (status: 'confirmed' | 'dismissed') => {
    if (open)
      review.mutate({ item: open, status }, { onSuccess: () => setOpen(null) })
  }
  const section = SECTIONS.news
  return (
    <BandCard
      id="suggestions-title"
      section={section}
      hint="Vus plusieurs fois, à confirmer"
      end={<BandCount value={suggestions.length} label="nouveaux" />}
    >
      <div className="space-y-1.5">
        <ul aria-label="Suggestions" className="space-y-0.5">
          {shown.map((item) => (
            <li key={item.id}>
              <DecisionRow
                item={item}
                today={today}
                color={section.color}
                amount={
                  <RowAmount item={item} credit={item.direction === 'credit'} />
                }
                line={describeSchedule(item)}
                onOpen={() => setOpen(item)}
              />
            </li>
          ))}
        </ul>
        {/* The card's foot (the owner found the two keys badly
            placed): two equal keys across, the list's own grey and the
            section's colour, nothing when there is nothing to do. */}
        {(hidden > 0 || confident.length > 0) && (
          <div className="flex flex-wrap gap-1.5">
            {hidden > 0 && (
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className="bg-muted/60 hover:bg-muted focus-visible:ring-ring/50 flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[0.875rem] px-3 text-[0.75rem] font-semibold outline-none focus-visible:ring-[3px] [&_svg]:size-4"
              >
                <ChevronDownIcon aria-hidden="true" />
                {plural(hidden, 'autre', 'autres')}
              </button>
            )}
            {confident.length > 0 && (
              <button
                type="button"
                disabled={confirmAll.isPending}
                onClick={() => confirmAll.mutate()}
                aria-label={`Tout confirmer (${confident.length})`}
                className="focus-visible:ring-ring/50 flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[0.875rem] px-3 text-[0.75rem] font-semibold outline-none focus-visible:ring-[3px] disabled:opacity-60 [&_svg]:size-4"
                style={{
                  background: `color-mix(in oklab, ${section.color} 14%, transparent)`,
                  color: `color-mix(in oklab, ${section.color} 85%, var(--foreground))`,
                }}
              >
                <CheckCheckIcon aria-hidden="true" />
                <span aria-hidden="true">
                  Tout confirmer · {confident.length}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
      <DecisionSheet
        item={open}
        today={today}
        color={section.color}
        amount={(item) => (
          <RowAmount item={item} credit={item.direction === 'credit'} />
        )}
        facts={(item) => [
          describeSchedule(item),
          formatChargeCount(item, today),
          item.accountName,
        ]}
        explain="Capi l’a vu revenir. Confirmer : il compte chaque mois. Ignorer : il ne sera plus proposé."
        confirm={{
          label: 'Confirmer',
          loading: review.isPending && review.variables.status === 'confirmed',
          onClick: () => decide('confirmed'),
        }}
        refuse={{
          label: 'Ignorer',
          loading: review.isPending && review.variables.status === 'dismissed',
          onClick: () => decide('dismissed'),
        }}
        onMore={(item) => {
          setOpen(null)
          onEdit(item)
        }}
        onOpenChange={(next) => {
          if (!next) setOpen(null)
        }}
      />
    </BandCard>
  )
}

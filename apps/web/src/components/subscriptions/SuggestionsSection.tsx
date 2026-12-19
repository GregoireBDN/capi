import { Button, IconDisc } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCheckIcon, CheckIcon, ChevronDownIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { RecurringItemDto } from '#/api/types.gen'
import { plural } from '#/lib/plural'
import { HIGH_CONFIDENCE } from './format'
import {
  afterRecurringChanged,
  confirmedMessage,
  confirmRecurringItems,
  recurringErrorMessage,
  updateRecurringItem,
} from './queries'
import { BandCard, BandCount } from './BandCard'
import { RowAmount } from './RecurringRow'
import { SECTIONS } from './sections'

/** Suggestions shown before « + N autres ». */
const FIRST_SHOWN = 4

interface SuggestionsSectionProps {
  suggestions: RecurringItemDto[]
  onEdit: (item: RecurringItemDto) => void
}

/**
 * Series the detector found since the last look (#545), in the « Nouveaux »
 * card (#1218): one row each to keep (✓) or
 * drop (✕, never suggested again) in one tap; the name opens the editor
 * (its charges, its confidence). « Tout confirmer » keeps the
 * high-confidence ones in one request. Detection runs after every import,
 * so there is nothing to start by hand here.
 */
export function SuggestionsSection({
  suggestions,
  onEdit,
}: SuggestionsSectionProps) {
  const queryClient = useQueryClient()
  const [showAll, setShowAll] = useState(false)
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

  const section = SECTIONS.news
  return (
    <BandCard
      id="suggestions-title"
      section={section}
      end={<BandCount value={suggestions.length} label="nouveaux" />}
    >
      <div className="space-y-2 px-1.5 pb-1.5">
        <ul aria-label="Suggestions" className="space-y-1">
          {shown.map((item) => (
            <li key={item.id} className="flex items-center gap-2">
              <button
                type="button"
                className="hover:bg-muted/50 focus-visible:ring-ring/50 rounded-control flex min-h-11 min-w-0 flex-1 items-center gap-3 px-1 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                onClick={() => onEdit(item)}
                aria-label={`Détails de ${item.name}`}
              >
                <IconDisc
                  color={section.color}
                  monogram={item.name}
                  size="lg"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">
                    {item.name}
                  </span>
                  <span className="text-muted-foreground block truncate text-xs tabular-nums">
                    <RowAmount
                      item={item}
                      credit={item.direction === 'credit'}
                    />
                  </span>
                </span>
              </button>
              <Button
                size="default"
                iconOnly
                pill
                variant="secondary"
                outline
                disabled={review.isPending}
                onClick={() => review.mutate({ item, status: 'dismissed' })}
                aria-label={`Ignorer ${item.name}`}
              >
                <XIcon />
              </Button>
              <Button
                size="default"
                iconOnly
                pill
                disabled={review.isPending}
                onClick={() => review.mutate({ item, status: 'confirmed' })}
                aria-label={`Confirmer ${item.name}`}
              >
                <CheckIcon />
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {hidden > 0 ? (
            <Button
              size="sm"
              variant="secondary"
              ghost
              iconStart={<ChevronDownIcon />}
              onClick={() => setShowAll(true)}
            >
              {plural(hidden, 'autre', 'autres')}
            </Button>
          ) : (
            <span />
          )}
          {confident.length > 0 && (
            <Button
              size="sm"
              outline
              iconStart={<CheckCheckIcon />}
              loading={confirmAll.isPending}
              onClick={() => confirmAll.mutate()}
            >
              Tout confirmer ({confident.length})
            </Button>
          )}
        </div>
      </div>
    </BandCard>
  )
}

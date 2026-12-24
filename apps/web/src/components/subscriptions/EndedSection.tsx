import { cn } from '@capi/ui'
import {
  BanIcon,
  ChevronRightIcon,
  PaperclipIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { ROW_BUTTON } from '#/lib/row-list'
import { BandCard, BandCount } from './BandCard'
import {
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
} from '@capi/shared/recurring'
import { RecurringAvatar } from './RecurringAvatar'
import { RowAmount } from './RecurringRow'
import { SECTIONS } from './sections'

/**
 * « Résiliés » (#270, made calmer by #784): confirmed items cancelled as of
 * today, out of the totals and the forecast, then « Ignorés »: two grey
 * cards, folded (#1218). « Résiliés » is open
 * when one was charged after its end date; hidden when there are none. Each
 * row keeps to one line under its name (#545): the amount struck through,
 * ⊘ and the end date, a paperclip when its cancellation proof is kept
 * (#948), a warning icon when it was charged after its end; the
 * words are in the editor (« Réactiver »).
 */
export function EndedSection({
  items,
  dismissed,
  today,
  onEdit,
}: {
  items: RecurringItemDto[]
  /** « Ignorés »: suggestions the owner said are not recurring. */
  dismissed: RecurringItemDto[]
  today: string
  onEdit: (item: RecurringItemDto) => void
}) {
  const charged = items.some((item) => item.chargedAfterEnd !== null)
  // Folded grey cards at the bottom of the page (« A · Une carte par
  // section », 2026-12-19): what no longer counts.
  return (
    <>
      {items.length > 0 && (
        <BandCard
          id="ended-title"
          section={SECTIONS.ended}
          folded
          open={charged}
          end={
            <BandCount
              value={items.length}
              label={items.length > 1 ? 'résiliés' : 'résilié'}
              folded
            />
          }
        >
          <ul className="space-y-0.5">
            {items.map((item) => {
              const warning = formatChargedAfterEnd(item, today)
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onEdit(item)}
                    aria-label={`Modifier ${item.name}`}
                    className={cn(
                      ROW_BUTTON,
                      'flex min-w-0 items-center gap-3 px-3 py-2',
                    )}
                  >
                    <span className="opacity-60 grayscale">
                      <RecurringAvatar item={item} today={today} />
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span className="flex items-baseline gap-x-2">
                        <span className="min-w-0 flex-1 truncate font-medium">
                          {item.name}
                        </span>
                        <s className="text-muted-foreground shrink-0 text-right font-semibold whitespace-nowrap tabular-nums">
                          <RowAmount item={item} credit={false} />
                        </s>
                      </span>
                      <span className="text-muted-foreground flex items-center gap-1.5 text-xs [&_svg]:size-3.5">
                        <BanIcon aria-hidden="true" className="shrink-0" />
                        <span className="sr-only">
                          {formatEnd(item, today)}
                        </span>
                        <span aria-hidden="true" className="min-w-0 truncate">
                          {formatDayMonth(item.endedOn!, today)}
                        </span>
                        {/* #948: its cancellation proof is kept. */}
                        {item.cancellationProofId && (
                          <span className="ml-auto flex shrink-0 items-center">
                            <PaperclipIcon aria-hidden="true" />
                            <span className="sr-only">
                              Preuve de résiliation
                            </span>
                          </span>
                        )}
                        {warning && (
                          <span
                            className={cn(
                              'text-warning-foreground dark:text-warning flex shrink-0 items-center',
                              !item.cancellationProofId && 'ml-auto',
                            )}
                          >
                            <TriangleAlertIcon aria-hidden="true" />
                            <span className="sr-only">{warning}</span>
                          </span>
                        )}
                      </span>
                    </span>
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="text-muted-foreground -ms-1 size-4 shrink-0"
                    />
                  </button>
                </li>
              )
            })}
          </ul>
        </BandCard>
      )}
      {dismissed.length > 0 && (
        <BandCard
          id="dismissed-title"
          section={SECTIONS.dismissed}
          folded
          end={
            <BandCount
              value={dismissed.length}
              label={dismissed.length > 1 ? 'ignorés' : 'ignoré'}
              folded
            />
          }
        >
          <ul className="space-y-0.5">
            {dismissed.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  aria-label={`Modifier ${item.name}`}
                  className={cn(
                    ROW_BUTTON,
                    'flex min-w-0 items-center gap-3 px-3 py-2',
                  )}
                  onClick={() => onEdit(item)}
                >
                  <span className="opacity-60 grayscale">
                    <RecurringAvatar item={item} today={today} />
                  </span>
                  <span className="text-muted-foreground min-w-0 flex-1 truncate">
                    {item.name}
                  </span>
                  <ChevronRightIcon
                    aria-hidden="true"
                    className="text-muted-foreground -ms-1 size-4 shrink-0"
                  />
                </button>
              </li>
            ))}
          </ul>
        </BandCard>
      )}
    </>
  )
}

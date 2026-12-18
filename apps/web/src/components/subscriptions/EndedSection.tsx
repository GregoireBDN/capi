import { cn, CountPill } from '@capi/ui'
import {
  BanIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  PaperclipIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { ROW_BUTTON, ROW_LIST } from '#/lib/row-list'
import { formatChargedAfterEnd, formatDayMonth, formatEnd } from './format'
import { RecurringAvatar } from './RecurringAvatar'
import { RowAmount } from './RecurringRow'

/**
 * « Résiliés » (#270, made calmer by #784): confirmed items cancelled as of
 * today, out of the totals and the forecast. Collapsed by default, open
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
  const count = items.length + dismissed.length
  if (count === 0) return null
  const charged = items.some((item) => item.chargedAfterEnd !== null)
  // One folded line at the bottom of the page (« C · Calme et clair »,
  // 2026-12-18): what no longer counts, cancelled then ignored.
  return (
    <CollapsedSection
      title="Résiliés et ignorés"
      count={count}
      countLabel="éléments résiliés ou ignorés"
      open={charged}
    >
      <ul className={ROW_LIST}>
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
                    <span className="sr-only">{formatEnd(item, today)}</span>
                    <span aria-hidden="true" className="min-w-0 truncate">
                      {formatDayMonth(item.endedOn!, today)}
                    </span>
                    {/* #948: its cancellation proof is kept. */}
                    {item.cancellationProofId && (
                      <span className="ml-auto flex shrink-0 items-center">
                        <PaperclipIcon aria-hidden="true" />
                        <span className="sr-only">Preuve de résiliation</span>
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
              </button>
            </li>
          )
        })}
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
            </button>
          </li>
        ))}
      </ul>
    </CollapsedSection>
  )
}

/**
 * A section folded under its heading line: chevron, title and count (#784). Shared by
 * « Résiliés » and « Ignorés ».
 */
function CollapsedSection({
  title,
  count,
  countLabel,
  open = false,
  children,
}: {
  title: string
  count: number
  countLabel: string
  open?: boolean
  children: React.ReactNode
}) {
  return (
    <details className="group min-w-0 space-y-2" open={open}>
      <summary className="-mx-1 flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronRightIcon
          aria-hidden="true"
          className="text-muted-foreground size-4 shrink-0 group-open:hidden"
        />
        <ChevronDownIcon
          aria-hidden="true"
          className="text-muted-foreground hidden size-4 shrink-0 group-open:block"
        />
        <h3 className="min-w-0 flex-1 truncate leading-tight font-bold tracking-tight">
          {title}
        </h3>
        <CountPill value={count} label={countLabel} />
      </summary>
      {children}
    </details>
  )
}

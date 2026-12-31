import { ItemRow } from '@capi/ui'
import { BanIcon, PaperclipIcon, TriangleAlertIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { FoldCard } from './SectionCards'
import {
  formatChargedAfterEnd,
  formatDayMonth,
  formatEnd,
} from '@capi/shared/recurring'
import { SubscriptionMark } from './SubscriptionMark'
import { RowAmount } from './RecurringRow'
import { markColor } from './SectionChoice'
import { SECTIONS } from './sections'

/** The mark of what no longer counts. */
function PaleMark({ item }: { item: RecurringItemDto }) {
  return (
    <span className="opacity-45">
      <SubscriptionMark
        name={item.name}
        icon={item.icon}
        color={markColor(item)}
      />
    </span>
  )
}

function EndedRow({
  item,
  today,
  onEdit,
}: {
  item: RecurringItemDto
  today: string
  onEdit: (item: RecurringItemDto) => void
}) {
  const warning = formatChargedAfterEnd(item, today)
  return (
    <ItemRow
      onClick={() => onEdit(item)}
      aria-label={`Modifier ${item.name}`}
      className="px-2.5"
      leading={<PaleMark item={item} />}
      title={item.name}
      wrapTitle
      subtitle={
        <>
          <BanIcon aria-hidden="true" />
          <span className="sr-only">{formatEnd(item, today)}</span>
          <span aria-hidden="true">{formatDayMonth(item.endedOn!, today)}</span>
          {/* #948: its cancellation proof is kept. */}
          {item.cancellationProofId && (
            <>
              <PaperclipIcon aria-hidden="true" />
              <span className="sr-only">Preuve de résiliation</span>
            </>
          )}
          {warning && (
            <>
              <TriangleAlertIcon
                aria-hidden="true"
                className="text-warning-foreground dark:text-warning"
              />
              <span className="sr-only">{warning}</span>
            </>
          )}
        </>
      }
      amount={
        <s className="text-muted-foreground">
          <RowAmount item={item} credit={false} />
        </s>
      }
      chevron="none"
    />
  )
}

/**
 * « Résiliés » (#270, made calmer by #784): confirmed items cancelled as of
 * today, out of the totals and the forecast, then « Ignorés »: two
 * white rows that unfold (#1878: grey on the grey page, they did not read). « Résiliés » is open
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
  return (
    <>
      {items.length > 0 && (
        <FoldCard
          id="ended-title"
          section={SECTIONS.ended}
          open={charged}
          count={items.length}
          label={items.length > 1 ? 'résiliés' : 'résilié'}
        >
          <ul className="space-y-0.5">
            {items.map((item) => (
              <li key={item.id}>
                <EndedRow item={item} today={today} onEdit={onEdit} />
              </li>
            ))}
          </ul>
        </FoldCard>
      )}
      {dismissed.length > 0 && (
        <FoldCard
          id="dismissed-title"
          section={SECTIONS.dismissed}
          count={dismissed.length}
          label={dismissed.length > 1 ? 'ignorés' : 'ignoré'}
        >
          <ul className="space-y-0.5">
            {dismissed.map((item) => (
              <li key={item.id}>
                <ItemRow
                  onClick={() => onEdit(item)}
                  aria-label={`Modifier ${item.name}`}
                  className="px-2.5"
                  leading={<PaleMark item={item} />}
                  title={item.name}
                  chevron="none"
                />
              </li>
            ))}
          </ul>
        </FoldCard>
      )}
    </>
  )
}

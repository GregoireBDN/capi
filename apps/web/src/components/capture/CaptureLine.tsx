import { IconDisc, ItemRow } from '@capi/ui'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { Amount } from '#/components/transactions'
import { formatShortDay } from '#/lib/period'
import { foreignAmount, SOURCE_LABELS } from './capture-view'
import { SOURCE_ICONS } from './source-icons'

/**
 * One payment captured on the phone (#1017), a plain row of « À confirmer »
 * (the owner's ask 2026-12-18: everything else in the panel a tap opens):
 * where it came from, the merchant, the day and card, the amount.
 */
export function CaptureLine({
  line,
  year,
  onOpen,
}: {
  line: CaptureInboxLineDto
  /** The current year: its days are written without it. */
  year: string
  onOpen: () => void
}) {
  const Icon = SOURCE_ICONS[line.source]
  const sub = [formatShortDay(line.day, year), line.card]
    .filter(Boolean)
    .join(' · ')
  return (
    <li>
      <ItemRow
        leading={
          <IconDisc
            color="var(--primary)"
            tone="tint"
            label={SOURCE_LABELS[line.source]}
          >
            <Icon />
          </IconDisc>
        }
        title={line.merchant}
        subtitle={sub}
        amount={foreignAmount(line) ?? <Amount cents={line.amountCents} />}
        onClick={onOpen}
      />
    </li>
  )
}

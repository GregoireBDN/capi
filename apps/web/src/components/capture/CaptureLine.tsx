import { IconDisc, ItemRow } from '@capi/ui'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { Amount } from '#/components/transactions'
import { formatShortDay } from '@capi/shared/period'
import { foreignAmount, SOURCE_LABELS } from '@capi/shared/captures'
import { SOURCE_ICONS } from './source-icons'

/**
 * One payment captured on the phone (#1017), its own card in « Paiements notés »
 * (the owner's ask 2026-12-18: everything else in the panel a tap opens):
 * the merchant, the amount, the day and where it came from (#1555).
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
        wrapTitle
        amountOnTitle
        wrapSubtitle
        subtitle={`${formatShortDay(line.day, year)} · ${SOURCE_LABELS[line.source]}`}
        amount={foreignAmount(line) ?? <Amount cents={line.amountCents} />}
        variant="card"
        onClick={onOpen}
      />
    </li>
  )
}

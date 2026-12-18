import {
  Amount,
  Card,
  IconDisc,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import {
  ArrowRightIcon,
  LandmarkIcon,
  NotebookPenIcon,
  SmartphoneIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { ImportPreviewRowDto } from '#/api'
import { isUnlinked } from './commit-payload'
import type { PreviewChoices } from './commit-payload'
import { formatShortDay } from './format'
import { formatForeign } from './manual-match'
import { PreviewSection } from './PreviewSections'

type Choice = 'merge' | 'both'

function Side({
  disc,
  amount,
  label,
}: {
  disc: ReactNode
  amount: ReactNode
  label: string
}) {
  return (
    <div className="@container bg-muted/60 flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-1 py-3">
      {disc}
      <span className="text-[0.95rem] font-semibold whitespace-nowrap tabular-nums @[8rem]:text-[1.05rem]">
        {amount}
      </span>
      <span className="text-muted-foreground text-sm whitespace-nowrap">
        {label}
      </span>
    </div>
  )
}

interface MergeCardProps {
  row: ImportPreviewRowDto
  choices: PreviewChoices
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}

/**
 * A payment noted in Capi face to face with its line in the statement
 * (#1019, « E · Face à face », 2026-12-18): both amounts, and « Fusionner »
 * (one operation, the note's category kept) or « Garder les deux ».
 */
function MergeCard({ row, choices, onUnlinkChange }: MergeCardProps) {
  const match = row.manualMatch!
  const name = row.merchant ?? row.rawLabel
  const value: Choice = isUnlinked(row, choices) ? 'both' : 'merge'
  return (
    <li data-testid={`line-${row.lineNumber}`}>
      <Card className="gap-3 px-3 py-3 max-[360px]:px-2">
        <div className="flex items-baseline justify-between gap-3 px-1">
          <p className="min-w-0 truncate font-semibold" title={row.rawLabel}>
            {name}
          </p>
          <p className="text-muted-foreground shrink-0 text-sm">
            {formatShortDay(row.bookingDate, String(new Date().getFullYear()))}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Side
            disc={
              <IconDisc color="var(--chart-7)" tone="tint" size="md">
                {match.captured ? <SmartphoneIcon /> : <NotebookPenIcon />}
              </IconDisc>
            }
            amount={
              match.foreign ? (
                `−${formatForeign(match.foreign)}`
              ) : (
                <Amount cents={match.amountCents} />
              )
            }
            label="Dans Capi"
          />
          <ArrowRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
          <Side
            disc={
              <IconDisc color="var(--chart-1)" tone="tint" size="md">
                <LandmarkIcon />
              </IconDisc>
            }
            amount={<Amount cents={row.amountCents} />}
            label="Relevé"
          />
        </div>
        {onUnlinkChange && (
          <SegmentedControl
            aria-label={`Que faire de « ${name} »`}
            value={value}
            onValueChange={(next) =>
              onUnlinkChange(row.lineNumber, next === 'both')
            }
            fullWidth
          >
            <SegmentedControlItem value="merge" className="max-[360px]:text-[0.8rem]">
              Fusionner
            </SegmentedControlItem>
            <SegmentedControlItem value="both" className="max-[360px]:text-[0.8rem]">
              Garder les deux
            </SegmentedControlItem>
          </SegmentedControl>
        )}
      </Card>
    </li>
  )
}

/** « À fusionner »: one card per payment noted by hand the file holds. */
export function MergePayments({
  rows,
  choices,
  onUnlinkChange,
}: {
  rows: ImportPreviewRowDto[]
  choices: PreviewChoices
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}) {
  if (rows.length === 0) return null
  return (
    <PreviewSection title="À fusionner" count={rows.length}>
      <ul className="space-y-3">
        {rows.map((row) => (
          <MergeCard
            key={row.lineNumber}
            row={row}
            choices={choices}
            onUnlinkChange={onUnlinkChange}
          />
        ))}
      </ul>
    </PreviewSection>
  )
}

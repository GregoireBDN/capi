import {
  Amount,
  Card,
  IconDisc,
  ItemRow,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import { LandmarkIcon, NotebookPenIcon, SmartphoneIcon } from 'lucide-react'
import type { ImportPreviewRowDto } from '#/api'
import { isUnlinked } from '@capi/shared/import-preview'
import type { PreviewChoices } from '@capi/shared/import-preview'
import { formatShortDay } from './format'
import { formatForeign } from './manual-match'
import { PreviewSection } from './PreviewSections'

interface MergeCardProps {
  row: ImportPreviewRowDto
  choices: PreviewChoices
  onUnlinkChange?: (lineNumber: number, unlinked: boolean) => void
}

/**
 * A payment noted in Capi above its line in the statement, joined by a
 * line (#1019, « F · Une carte », 2026-12-18), then a switch « Fusionner » (one
 * operation, the note's category kept) / « Séparer » (both kept).
 */
function MergeCard({ row, choices, onUnlinkChange }: MergeCardProps) {
  const match = row.manualMatch!
  const year = String(new Date().getFullYear())
  const apart = isUnlinked(row, choices)
  return (
    <li data-testid={`line-${row.lineNumber}`}>
      <Card className="gap-2 pt-1 pb-3">
        <div className="relative">
          <span
            aria-hidden
            className="bg-chart-7/40 absolute top-10 bottom-10 left-[31px] w-0.5 rounded-full"
          />
          <ItemRow
            leading={
              <IconDisc color="var(--chart-7)" tone="tint" size="lg">
                {match.captured ? <SmartphoneIcon /> : <NotebookPenIcon />}
              </IconDisc>
            }
            title={match.rawLabel}
            subtitle={`Dans Capi · ${formatShortDay(match.bookingDate, year)}`}
            amount={
              match.foreign ? (
                <span className="font-semibold whitespace-nowrap tabular-nums">
                  −{formatForeign(match.foreign)}
                </span>
              ) : (
                <Amount cents={match.amountCents} className="font-semibold" />
              )
            }
          />
          <ItemRow
            leading={
              <IconDisc color="var(--chart-1)" tone="tint" size="lg">
                <LandmarkIcon />
              </IconDisc>
            }
            title={row.merchant ?? row.rawLabel}
            subtitle={`Relevé · ${formatShortDay(row.bookingDate, year)}`}
            amount={
              <Amount cents={row.amountCents} className="font-semibold" />
            }
          />
        </div>
        {onUnlinkChange && (
          <div className="px-3">
            <SegmentedControl
              aria-label={`Que faire de « ${match.rawLabel} »`}
              value={apart ? 'apart' : 'merge'}
              onValueChange={(next) =>
                onUnlinkChange(row.lineNumber, next === 'apart')
              }
              fullWidth
            >
              <SegmentedControlItem value="merge">
                Fusionner
              </SegmentedControlItem>
              <SegmentedControlItem value="apart">Séparer</SegmentedControlItem>
            </SegmentedControl>
          </div>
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

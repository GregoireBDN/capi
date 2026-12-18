import { Amount, Button, Card, IconDisc, ItemRow } from '@capi/ui'
import { LandmarkIcon, NotebookPenIcon, SmartphoneIcon } from 'lucide-react'
import type { ImportPreviewRowDto } from '#/api'
import { isUnlinked } from './commit-payload'
import type { PreviewChoices } from './commit-payload'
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
 * line (#1019, « F · Une carte », 2026-12-18), then « Fusionner » (one
 * operation, the note's category kept) or « Séparer » (both kept).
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
          <div
            role="group"
            aria-label={`Que faire de « ${match.rawLabel} »`}
            className="grid grid-cols-2 gap-2 px-3"
          >
            <Button
              type="button"
              variant={apart ? 'secondary' : 'primary'}
              aria-pressed={!apart}
              className="min-w-0 px-1 whitespace-nowrap"
              onClick={() => onUnlinkChange(row.lineNumber, false)}
            >
              Fusionner
            </Button>
            <Button
              type="button"
              variant={apart ? 'primary' : 'secondary'}
              aria-pressed={apart}
              className="min-w-0 px-1 whitespace-nowrap"
              onClick={() => onUnlinkChange(row.lineNumber, true)}
            >
              Séparer
            </Button>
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

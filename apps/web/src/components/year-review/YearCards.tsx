import { IconDisc, ItemRow } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  LandmarkIcon,
  RepeatIcon,
  TargetIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import type { YearCategoryDto, YearReviewDto } from '#/api/types.gen'
import { SectionTitle } from '#/components/shared'
import { SpendingCategoryIcon } from '#/components/spending'
import { formatSignedWholeEuros, formatWholeEuros } from '@capi/shared/money'
import { useModuleOn } from '#/lib/modules'
import { increaseNote, yearTiles } from '@capi/shared/year-review'
import { ROUTES } from '#/lib/routes'

/** The year review's cards after the categories (#666, E #1094). */

/** The category that grew the most: its own card, the rise in red. */
export function Increase({
  data,
  category,
}: {
  data: YearReviewDto
  category: YearCategoryDto
}) {
  return (
    <section data-slot="year-increase" className="min-w-0 space-y-1.5">
      <SectionTitle title="Le plus en hausse" />
      <ItemRow
        variant="card"
        leading={<SpendingCategoryIcon item={category} />}
        title={category.name ?? 'Sans catégorie'}
        subtitle={increaseNote(category, data.period)}
        amount={
          <span className="text-chart-delta-bad inline-flex items-center gap-1">
            <TrendingUpIcon aria-hidden className="size-4" />
            {formatSignedWholeEuros(category.deltaCents)}
          </span>
        }
        amountNote={formatWholeEuros(category.spentCents)}
      />
    </section>
  )
}

/** One card per figure that has its own page (E: one card per item). */
function Tile({
  icon,
  color,
  label,
  value,
  note,
  to,
  noteClassName,
}: {
  icon: ReactNode
  color: string
  label: string
  value: string
  note: ReactNode
  to: string
  noteClassName?: string
}) {
  return (
    <ItemRow
      asChild
      variant="card"
      leading={
        <IconDisc color={color} tone="tint" size="lg">
          {icon}
        </IconDisc>
      }
      title={label}
      amount={value}
      // A gain is a figure: under the amount, as in the app (#1550).
      {...(noteClassName
        ? { amountNote: <span className={noteClassName}>{note}</span> }
        : { subtitle: note })}
    >
      <Link to={to} />
    </ItemRow>
  )
}

const TILE_LOOKS = {
  'net-worth': {
    icon: <LandmarkIcon />,
    color: 'var(--chart-savings)',
    to: ROUTES.netWorth,
  },
  recurring: {
    icon: <RepeatIcon />,
    color: 'var(--chart-5)',
    to: ROUTES.subscriptions,
  },
  envelopes: {
    icon: <TargetIcon />,
    color: 'var(--chart-1)',
    to: ROUTES.reserves,
  },
}

const NOTE_TONES = {
  good: 'text-chart-delta-good font-semibold',
  bad: 'text-chart-delta-bad font-semibold',
}

export function Tiles({ data }: { data: YearReviewDto }) {
  const tiles = yearTiles(data, useModuleOn('envelopes'))
  if (tiles.length === 0) return null
  // Their own section (owner, 2026-12-18), one card each, one column.
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title="Et aussi" />
      <div className="space-y-2">
        {tiles.map((tile) => (
          <Tile
            key={tile.key}
            {...TILE_LOOKS[tile.key]}
            label={tile.label}
            value={tile.value}
            note={
              // « depuis janv. » for readers: the card stays one short line.
              <>
                {tile.note}
                {tile.noteHeard && (
                  <span className="sr-only"> {tile.noteHeard}</span>
                )}
              </>
            }
            noteClassName={tile.tone && NOTE_TONES[tile.tone]}
          />
        ))}
      </div>
    </section>
  )
}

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
import { formatShortDay } from '@capi/shared/period'
import { ROUTES } from '#/lib/routes'

/** The year review's cards after the categories (#666, E #1094). */

/** « au 28 nov. » after a comparison with a partial year. */
function sameDays(data: YearReviewDto): string {
  return data.period.status === 'partial' && data.period.previousUntil
    ? `, au ${formatShortDay(data.period.previousUntil)}`
    : ''
}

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
        subtitle={`${formatWholeEuros(category.previousSpentCents)} en ${data.period.previousYear}${sameDays(data)}`}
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
      subtitle={<span className={noteClassName}>{note}</span>}
    >
      <Link to={to} />
    </ItemRow>
  )
}

export function Tiles({ data }: { data: YearReviewDto }) {
  const { netWorth, recurring, envelopes } = data
  const tiles: ReactNode[] = []
  if (netWorth.endCents !== null) {
    const delta =
      netWorth.startCents === null
        ? null
        : netWorth.endCents - netWorth.startCents
    tiles.push(
      <Tile
        key="net-worth"
        icon={<LandmarkIcon />}
        color="var(--chart-savings)"
        label="Patrimoine"
        value={formatWholeEuros(netWorth.endCents)}
        note={
          delta === null ? (
            `au ${formatShortDay(netWorth.endDate)}`
          ) : (
            // « depuis janv. » for readers: the card stays one short line.
            <>
              {formatSignedWholeEuros(delta)}
              <span className="sr-only"> depuis janv.</span>
            </>
          )
        }
        noteClassName={
          delta === null
            ? undefined
            : delta >= 0
              ? 'text-chart-delta-good font-semibold'
              : 'text-chart-delta-bad font-semibold'
        }
        to={ROUTES.netWorth}
      />,
    )
  }
  if (recurring && recurring.count > 0) {
    tiles.push(
      <Tile
        key="recurring"
        icon={<RepeatIcon />}
        color="var(--chart-7)"
        label="Abonnements"
        value={formatWholeEuros(recurring.yearlyCents)}
        note="par an"
        to={ROUTES.subscriptions}
      />,
    )
  }
  if (useModuleOn('envelopes') && envelopes && envelopes.withTargetCount > 0) {
    tiles.push(
      <Tile
        key="envelopes"
        icon={<TargetIcon />}
        color="var(--chart-3)"
        label="Enveloppes"
        value={`${envelopes.reachedCount} sur ${envelopes.withTargetCount}`}
        note="atteintes"
        to={ROUTES.reserves}
      />,
    )
  }
  if (tiles.length === 0) return null
  // Their own section (owner, 2026-12-18), one card each, one column.
  return (
    <section className="min-w-0 space-y-1.5">
      <SectionTitle title="Et aussi" />
      <div className="space-y-2">{tiles}</div>
    </section>
  )
}

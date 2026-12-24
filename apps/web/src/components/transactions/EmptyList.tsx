import { Button, EmptyState } from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  ArrowLeftRightIcon,
  CircleCheckBigIcon,
  FileUpIcon,
  SearchXIcon,
} from 'lucide-react'
import { formatMonth } from '@capi/shared/calendar'
import { nearestMonthWithData } from '@capi/shared/month-state'
import type { CoverageDto } from '#/api/types.gen'
import { ROUTES } from '#/lib/routes'

/** An empty state inside the list's card: the card is its frame. */
const IN_CARD = 'border-0'

interface EmptyListProps {
  /** Filters besides the month are set. */
  filtered: boolean
  /** The whole history is shown ("Toutes les dates"). */
  allMonths: boolean
  month: string
  coverage: CoverageDto | undefined
  onReset: () => void
  onMonthChange: (month: string) => void
}

/**
 * Nothing to list: the filters match nothing (reset them), or the month has
 * no transaction (go to the nearest month with some, import a statement or
 * add one by hand with the page's button), or there is no transaction at all.
 */
export function EmptyList({
  filtered,
  allMonths,
  month,
  coverage,
  onReset,
  onMonthChange,
}: EmptyListProps) {
  if (filtered) {
    return (
      <EmptyState
        className={IN_CARD}
        icon={<SearchXIcon />}
        title="Aucun résultat"
        actions={<Button onClick={onReset}>Réinitialiser les filtres</Button>}
      />
    )
  }
  const nearest =
    allMonths || coverage === undefined
      ? null
      : nearestMonthWithData(coverage.months, month)
  const importLink = (
    <Button
      asChild
      ghost={nearest !== null}
      size={nearest === null ? undefined : 'sm'}
    >
      <Link to={ROUTES.import}>
        <FileUpIcon aria-hidden />
        Importer un relevé
      </Link>
    </Button>
  )
  return (
    <EmptyState
      className={IN_CARD}
      icon={<ArrowLeftRightIcon />}
      title={
        allMonths
          ? 'Pas encore d’opération'
          : `Rien en ${formatMonth(month).toLowerCase()}`
      }
      actions={
        <>
          {nearest !== null && (
            <Button onClick={() => onMonthChange(nearest)}>
              Voir {formatMonth(nearest).toLowerCase()}
            </Button>
          )}
          {importLink}
        </>
      }
    />
  )
}

/**
 * « À revoir » is empty (#322): everything is filed. Offers every date when
 * one month is shown, and the whole list.
 */
export function ReviewDone({
  allMonths,
  month,
  onAllDates,
  onLeave,
}: {
  allMonths: boolean
  month: string
  onAllDates: () => void
  onLeave: () => void
}) {
  return (
    <EmptyState
      className={IN_CARD}
      icon={<CircleCheckBigIcon />}
      title={
        allMonths
          ? 'Tout est à jour'
          : `Rien à revoir en ${formatMonth(month).toLowerCase()}`
      }
      actions={
        <>
          {!allMonths && (
            <Button onClick={onAllDates}>Voir toutes les dates</Button>
          )}
          <Button ghost size="sm" onClick={onLeave}>
            Voir les opérations
          </Button>
        </>
      }
    />
  )
}

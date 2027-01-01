import { Card, cn } from '@capi/ui'
import { FileUpIcon } from 'lucide-react'
import { ADD_STATEMENT } from '@capi/shared/account-page'
import { TouchCurve } from '#/components/shared'
import type { CurvePoint } from '#/components/shared'

/** The statement an account misses: why, and how to add it. */
export interface StatementGap {
  /** « les opérations s’arrêtent au 12 oct. » */
  why: string
  /** Without it the account is archived: the gap only says. */
  onImport?: () => void
}

/**
 * The balance's month ends as the dashboard's curve, in a card under the
 * big figure: touched, the figure shows that month end. While a statement
 * is missing (#1902, the owner's « Courbe coupée »), the curve stops short
 * and the pale days after it are the key that adds it; without a curve to
 * cut, they are the whole card.
 */
export function BalanceCurve({
  points,
  active,
  onActive,
  gap,
}: {
  points: CurvePoint[]
  active: number | null
  onActive: (index: number | null) => void
  gap: StatementGap | null
}) {
  const curve = points.length > 0
  if (!curve && !gap) return null
  return (
    <Card className="flex min-w-0 flex-row items-stretch gap-0 overflow-hidden p-0">
      {curve && (
        <div className={cn('min-w-0 flex-1 py-3 pl-3', !gap && 'pr-3')}>
          <TouchCurve
            label="Solde en fin de mois"
            testId="balance"
            points={points}
            active={active}
            onActive={onActive}
            endDot={gap !== null}
          />
        </div>
      )}
      {gap && <Gap {...gap} alone={!curve} />}
    </Card>
  )
}

function Gap({
  why,
  onImport,
  alone,
}: StatementGap & {
  /** No curve beside it: a row on the whole card. */
  alone: boolean
}) {
  const place = cn(
    'bg-primary/15 text-primary flex items-center justify-center gap-2 px-1.5 py-3 text-sm leading-tight font-semibold',
    alone ? 'w-full' : 'w-[37%] shrink-0 flex-col text-center md:w-[28%]',
  )
  if (!onImport)
    return (
      <p role="status" className={place}>
        Relevé manquant<span className="sr-only">, {why}</span>
      </p>
    )
  return (
    <button
      type="button"
      aria-label={`${ADD_STATEMENT}, ${why}`}
      className={cn(
        place,
        'focus-visible:ring-ring hover:bg-primary/20 outline-none focus-visible:ring-2 focus-visible:ring-inset',
      )}
      onClick={onImport}
    >
      <span className="bg-primary text-primary-foreground grid size-10 shrink-0 place-items-center rounded-full md:size-12">
        <FileUpIcon aria-hidden className="size-5" />
      </span>
      <span className={cn(!alone && 'max-w-[6em]')}>{ADD_STATEMENT}</span>
    </button>
  )
}

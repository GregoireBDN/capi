import { Card, cn, Sheet, SheetContent, useIsMobile } from '@capi/ui'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MonthCloseDto } from '#/api/types.gen'
import {
  EditorHeader,
  editorSide,
  PanelPages,
  SheetScroll,
} from '#/components/sheets'
import { MergePanel } from '#/components/operation-merge'
import { SectionTitle } from '#/components/shared'
import {
  ImportsStep,
  InvestmentsStep,
  RecurringStep,
  ReviewQueueStep,
} from './FixDetails'
import type { FixProps } from './FixDetails'
import { IntegrityHead, IntegrityStep } from './IntegrityStep'
import type { IntegrityState, Merge } from './IntegrityStep'
import { ROW, TEXT } from './row'
import { useModuleOn } from '#/lib/modules'
import { FIX_TITLES } from '@capi/shared/month-review'
import type { FixKey } from '@capi/shared/month-review'
import { monthSteps, stepsTitle } from '@capi/shared/month-steps'
import type { MonthStep } from '@capi/shared/month-steps'
import { ROUTES } from '#/lib/routes'

/**
 * `monthSteps` as the owner sees them: none while the review has not
 * answered, and no « Abonnements » step while that module is off (ADR 0013
 * § 4, #984).
 */
export function useMonthSteps(
  review: MonthCloseDto | undefined,
  integrity: IntegrityState,
): MonthStep[] {
  const subscriptionsOn = useModuleOn('subscriptions')
  return review ? monthSteps(review, integrity, subscriptionsOn) : []
}

const TITLE_ID = 'month-steps-title'

/**
 * « Avant de clôturer » (#1900): the month's steps as a list to tick, with
 * the close key under them, last on the page. What is left says what to do
 * (« Revoir 4 opérations ») and opens where it is fixed: its detail in a
 * sheet, or its page when there is nothing to read first.
 */
export function MonthFixes({
  steps,
  integrity,
  children,
  ...props
}: FixProps & {
  steps: readonly MonthStep[]
  integrity: IntegrityState
  /** The close key. */
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  // The step stays drawn while the sheet slides away.
  const [shown, setShown] = useState<FixKey>('imports')
  const isMobile = useIsMobile()
  // A step done in its sheet closes it.
  const left = steps.some((step) => step.key === shown && step.left)
  return (
    <section aria-labelledby={TITLE_ID} className="space-y-1.5">
      <SectionTitle id={TITLE_ID} title={stepsTitle(steps)} tight />
      <Card className="gap-2 px-2 pt-2 pb-3">
        <ul>
          {steps.map((step) => (
            <li key={step.key}>
              <StepRow
                step={step}
                month={props.review.month}
                onOpen={() => {
                  setShown(step.key)
                  setOpen(true)
                }}
              />
            </li>
          ))}
        </ul>
        <div className="flex px-1">{children}</div>
      </Card>
      <Sheet open={open && left} onOpenChange={setOpen}>
        <SheetContent side={editorSide(isMobile)} className="gap-0">
          {/* A merge takes the list's place: never a panel over a panel. */}
          <PanelPages key={shown} fits={!isMobile}>
            {(turn) => (
              <>
                {shown === 'integrity' ? (
                  <IntegrityHead integrity={integrity.data} />
                ) : (
                  <EditorHeader title={FIX_TITLES[shown]} />
                )}
                <SheetScroll className="space-y-3 px-4 pt-2 pb-6 text-sm">
                  <FixBody
                    fix={shown}
                    integrity={integrity}
                    onMerge={(merge) =>
                      turn((back) => (
                        <MergePanel {...merge} onBack={back} onDone={back} />
                      ))
                    }
                    {...props}
                  />
                </SheetScroll>
              </>
            )}
          </PanelPages>
        </SheetContent>
      </Sheet>
    </section>
  )
}

/** The circle of a step: empty while it is left, a white tick once done. */
function Tick({ done }: { done: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full',
        done
          ? 'bg-primary text-primary-foreground'
          : 'border-primary/30 border-2',
      )}
    >
      {done && <CheckIcon className="size-3.5" strokeWidth={3.5} />}
    </span>
  )
}

/** A step: done, a quiet line; left, a way to where it is fixed. */
function StepRow({
  step: { words, left },
  month,
  onOpen,
}: {
  step: MonthStep
  month: string
  onOpen: () => void
}) {
  const line = cn(ROW, TEXT, 'w-full text-left')
  if (!left)
    return (
      <div className={cn(line, 'text-muted-foreground hover:bg-transparent')}>
        <Tick done />
        {words}
        <span className="sr-only">, fait</span>
      </div>
    )
  const inner = (
    <>
      <Tick done={false} />
      <span className="min-w-0 flex-1 font-medium">{words}</span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground size-4 shrink-0"
      />
    </>
  )
  if (left.link === 'review')
    return (
      <Link
        to={ROUTES.transactions}
        search={{ review: true, month }}
        className={line}
      >
        {inner}
      </Link>
    )
  if (left.link === 'subscriptions')
    return (
      <Link to={ROUTES.subscriptions} className={line}>
        {inner}
      </Link>
    )
  return (
    <button type="button" className={line} onClick={onOpen}>
      {inner}
    </button>
  )
}

function FixBody({
  fix,
  integrity,
  onMerge,
  ...props
}: FixProps & {
  fix: FixKey
  integrity: IntegrityState
  onMerge: (merge: Merge) => void
}): ReactNode {
  switch (fix) {
    case 'imports':
      return <ImportsStep review={props.review} />
    case 'review_queue':
      return <ReviewQueueStep review={props.review} />
    case 'recurring':
      return <RecurringStep {...props} />
    case 'investments':
      return <InvestmentsStep review={props.review} />
    case 'integrity':
      return <IntegrityStep integrity={integrity} onMerge={onMerge} />
  }
}

import {
  Card,
  CountPill,
  ItemRow,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { MonthCloseDto } from '#/api/types.gen'
import { EditorHeader, editorSide, SheetScroll } from '#/components/sheets'
import {
  ImportsStep,
  InvestmentsStep,
  RecurringStep,
  ReviewQueueStep,
} from './FixDetails'
import type { FixProps } from './FixDetails'
import { IntegrityStep } from './IntegrityStep'
import type { IntegrityState } from './IntegrityStep'
import { useModuleOn } from '#/lib/modules'
import { fixesLeft, fixesText, fixLabel } from '@capi/shared/month-review'
import type { Fix, FixKey } from '@capi/shared/month-review'
import { ROUTES } from '#/lib/routes'

/**
 * `fixesLeft` as the owner sees them: none while the review has not answered,
 * and no « Abonnements » step while that module is off (ADR 0013 § 4, #984).
 */
export function useFixesLeft(
  review: MonthCloseDto | undefined,
  integrity: IntegrityState,
): Fix[] {
  const subscriptionsOn = useModuleOn('subscriptions')
  return review ? fixesLeft(review, integrity, subscriptionsOn) : []
}

const PILL =
  'bg-primary/15 text-primary inline-flex shrink-0 items-center gap-0.5 rounded-full py-1 pr-1.5 pl-2.5 text-xs font-semibold whitespace-nowrap [&_svg]:size-3.5'

/**
 * « 15 à régler › » (#1900): the steps left before the close as one small
 * blue pill level with the month's answer, no longer a card each. It opens
 * their list in a sheet, a step turning the sheet's page; a single step
 * opens at once. « Tout est en ordre » once none is left.
 */
export function FixesPill({
  fixes,
  integrity,
  ...props
}: FixProps & { fixes: Fix[]; integrity: IntegrityState }) {
  const [open, setOpen] = useState(false)
  const [step, setStep] = useState<FixKey | null>(null)
  const isMobile = useIsMobile()
  const text = fixesText(fixes)
  if (text === null)
    return (
      <span className={PILL}>
        <CheckIcon aria-hidden strokeWidth={3} className="mr-0.5" />
        <span className="pr-1">Tout est en ordre</span>
      </span>
    )
  const current = fixes.find((fix) => fix.key === step)
  const show = () => {
    const [first, ...others] = fixes
    setStep(others.length === 0 && !first.link ? first.key : null)
    setOpen(true)
  }
  return (
    <>
      <button
        type="button"
        className={`${PILL} hover:bg-primary/20 focus-visible:ring-ring/50 touch-hitbox outline-none focus-visible:ring-[3px]`}
        onClick={show}
      >
        {text}
        <ChevronRightIcon aria-hidden />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side={editorSide(isMobile)} className="gap-0">
          <EditorHeader
            title={current?.title ?? 'À régler'}
            onBack={
              current && fixes.length > 1 ? () => setStep(null) : undefined
            }
          />
          <SheetScroll className="space-y-3 px-4 pt-2 pb-6 text-sm">
            {current ? (
              <FixBody fix={current.key} integrity={integrity} {...props} />
            ) : (
              <FixList
                fixes={fixes}
                month={props.review.month}
                onOpen={setStep}
              />
            )}
          </SheetScroll>
        </SheetContent>
      </Sheet>
    </>
  )
}

/** The steps left, a line each: its name, its count. */
function FixList({
  fixes,
  month,
  onOpen,
}: {
  fixes: Fix[]
  month: string
  onOpen: (step: FixKey) => void
}) {
  return (
    <Card className="px-2 py-2 text-base">
      <ul aria-label="À régler">
        {fixes.map((fix) => (
          <li key={fix.key}>
            <FixRow fix={fix} month={month} onClick={() => onOpen(fix.key)} />
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** A step with nothing to read first goes straight to where it is fixed. */
function FixRow({
  fix,
  month,
  onClick,
}: {
  fix: Fix
  month: string
  onClick: () => void
}) {
  const row = {
    'data-fix': fix.key,
    'aria-label': fixLabel(fix),
    title: fix.title,
    wrapTitle: true,
    trailing: fix.count !== null && fix.count > 0 && (
      <CountPill aria-hidden value={fix.count} label={fix.title} />
    ),
  }
  if (fix.link === 'review')
    return (
      <ItemRow asChild {...row}>
        <Link to={ROUTES.transactions} search={{ review: true, month }} />
      </ItemRow>
    )
  if (fix.link === 'subscriptions')
    return (
      <ItemRow asChild {...row}>
        <Link to={ROUTES.subscriptions} />
      </ItemRow>
    )
  return <ItemRow {...row} onClick={onClick} />
}

function FixBody({
  fix,
  integrity,
  ...props
}: FixProps & { fix: FixKey; integrity: IntegrityState }): ReactNode {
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
      return <IntegrityStep integrity={integrity} />
  }
}

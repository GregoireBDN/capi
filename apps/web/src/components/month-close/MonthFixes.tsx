import {
  CountPill,
  IconDisc,
  ItemRow,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import {
  CheckIcon,
  FileUpIcon,
  RepeatIcon,
  ScaleIcon,
  TagIcon,
  TrendingUpIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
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
  EstimatedValues,
  ImportsStep,
  InvestmentsStep,
  RecurringStep,
  ReviewQueueStep,
} from './FixDetails'
import type { FixProps } from './FixDetails'
import { IntegrityHead, IntegrityStep } from './IntegrityStep'
import type { IntegrityState, Merge } from './IntegrityStep'
import { useModuleOn } from '#/lib/modules'
import { fixesLeft, fixLabel } from '@capi/shared/month-review'
import type { Fix, FixKey } from '@capi/shared/month-review'
import { ROUTES } from '#/lib/routes'

const FIX_ICONS: Record<FixKey, LucideIcon> = {
  imports: FileUpIcon,
  review_queue: TagIcon,
  recurring: RepeatIcon,
  investments: TrendingUpIcon,
  integrity: ScaleIcon,
}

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

/**
 * « À régler »: one round icon per step left, its count on it; a tap opens
 * the step in a sheet. « Tout est en ordre » once none is left.
 */
export function MonthFixes({
  fixes,
  integrity,
  ...props
}: FixProps & { fixes: Fix[]; integrity: IntegrityState }) {
  const [open, setOpen] = useState<Fix['key'] | null>(null)
  const isMobile = useIsMobile()
  const current = fixes.find((fix) => fix.key === open)

  if (fixes.length === 0) {
    return (
      <section className="space-y-2">
        <div className="card-surface rounded-card flex min-h-14 items-center gap-3 px-3 py-2.5">
          <span className="bg-chart-delta-good grid size-10 shrink-0 place-items-center rounded-full text-white">
            <CheckIcon aria-hidden className="size-[0.95rem]" strokeWidth={3} />
          </span>
          <p className="text-sm font-semibold">Tout est en ordre</p>
        </div>
        <EstimatedValues review={props.review} />
      </section>
    )
  }

  return (
    <section aria-labelledby="month-fixes-title" className="space-y-1.5">
      {/* E (owner, 2026-12-18): the title on the page, one card per step. */}
      <SectionTitle id="month-fixes-title" title="À régler" />
      <ul className="space-y-2">
        {fixes.map((fix) => (
          <li key={fix.key}>
            {fix.link ? (
              <FixRow fix={fix} month={props.review.month} />
            ) : (
              <FixRow fix={fix} onClick={() => setOpen(fix.key)} />
            )}
          </li>
        ))}
      </ul>
      <EstimatedValues review={props.review} />

      <Sheet
        open={current !== undefined}
        onOpenChange={(next) => !next && setOpen(null)}
      >
        <SheetContent side={editorSide(isMobile)} className="gap-0">
          {current && (
            // A merge takes the list's place: never a panel over a panel.
            <PanelPages key={current.key} fits={!isMobile}>
              {(turn) => (
                <>
                  {current.key === 'integrity' ? (
                    <IntegrityHead integrity={integrity.data} />
                  ) : (
                    <EditorHeader title={current.title} />
                  )}
                  <SheetScroll className="space-y-3 px-4 pt-2 pb-6 text-sm">
                    <FixBody
                      fix={current.key}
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
          )}
        </SheetContent>
      </Sheet>
    </section>
  )
}

/** A step left: its card, its icon on a pale orange disc, its count at the end. */
function FixRow({
  fix,
  onClick,
  month,
}: {
  fix: Fix
  onClick?: () => void
  month?: string
}) {
  const label = fixLabel(fix)
  const Icon = FIX_ICONS[fix.key]
  const row = {
    variant: 'card' as const,
    'data-fix': fix.key,
    'aria-label': label,
    leading: (
      <IconDisc color="var(--chart-over)" tone="tint" size="lg">
        <Icon />
      </IconDisc>
    ),
    title: fix.short,
    trailing: fix.count !== null && fix.count > 0 && (
      <CountPill aria-hidden value={fix.count} label={fix.title} />
    ),
  }
  if (fix.link === 'review' && month) {
    return (
      <ItemRow asChild {...row}>
        <Link to={ROUTES.transactions} search={{ review: true, month }} />
      </ItemRow>
    )
  }
  if (fix.link === 'subscriptions') {
    return (
      <ItemRow asChild {...row}>
        <Link to={ROUTES.subscriptions} />
      </ItemRow>
    )
  }
  return <ItemRow {...row} onClick={onClick} />
}

function FixBody({
  fix,
  integrity,
  onMerge,
  ...props
}: FixProps & {
  fix: Fix['key']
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

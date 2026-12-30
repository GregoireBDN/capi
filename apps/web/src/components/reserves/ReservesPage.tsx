import { Meter, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  MailPlusIcon,
  PiggyBankIcon,
  ShieldIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReservesDto } from '#/api/types.gen'
import {
  PageHeader,
  menuPageLead,
  useRegisterPageAction,
} from '#/components/app-shell'
import {
  CreateEnvelopeSheet,
  EnvelopeAvatar,
  OffersCard,
  envelopeColor,
} from '#/components/envelopes'
import { SectionTitle } from '#/components/shared'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { LoadError } from '#/components/errors'
import { cushionMonths, cushionSpan } from '@capi/shared/reserves'
import { PlanHead } from './PlanHead'
import { ReservesEmpty } from './ReservesEmpty'
import { CushionSheet } from './CushionSheet'
import { Tubes } from './Tubes'
import { MonthlySheet } from './MonthlySheet'
import type { MonthlyTarget } from './MonthlySheet'
import { reservesQuery } from './queries'

/**
 * Réserves (#996, the owner's « B · Réserves »; #1075; « B · Anneau de
 * côté », #1095): the savings plan, out of Patrimoine. « De côté » is the
 * big figure with « chaque mois » beside it; « À ranger » comes next, what
 * is to do first, as in the app (#1553); then one card per reserve in his
 * order with « Nouvelle réserve », and the cushion's row (no history: the
 * owner, 2026-12-18).
 */
export function ReservesPage() {
  const plan = useQuery(reservesQuery)
  const [creating, setCreating] = useState(false)
  const [monthly, setMonthly] = useState<MonthlyTarget | null>(null)
  const [cushion, setCushion] = useState(false)
  const data = plan.data

  useRegisterPageAction({
    label: 'Nouvelle réserve',
    icon: <MailPlusIcon />,
    onSelect: () => setCreating(true),
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Réserves"
        // Opened from the menu: its tile goes back there (the owner, #1095).
        {...menuPageLead(<PiggyBankIcon />)}
        actions={
          data && data.reserves.length > 0
            ? [
                {
                  label: 'Matelas',
                  icon: <ShieldIcon />,
                  onSelect: () => setCushion(true),
                },
              ]
            : []
        }
      />

      {plan.isPending && <Skeleton className="h-80 rounded-card" />}
      {plan.isError && !data && (
        <LoadError error={plan.error} onRetry={() => plan.refetch()} />
      )}

      {data && data.reserves.length === 0 && (
        <>
          <ReservesEmpty
            onCushion={() => setCushion(true)}
            onCreate={() => setCreating(true)}
          />
          <OffersCard />
        </>
      )}

      {data && data.reserves.length > 0 && (
        <>
          <PlanHead plan={data} onMonthly={() => setMonthly('month')} />
          <OffersCard />
          <section aria-labelledby="reserves-list" className="space-y-1.5">
            <SectionTitle id="reserves-list" title="Réserves" />
            <Tubes
              reserves={data.reserves}
              currentMonth={data.currentMonth}
              onShare={setMonthly}
              onCreate={() => setCreating(true)}
            />
          </section>
          <CushionCard plan={data} onOpen={() => setCushion(true)} />
        </>
      )}

      <CreateEnvelopeSheet open={creating} onOpenChange={setCreating} />
      {data && (
        <>
          <MonthlySheet
            target={monthly}
            onClose={() => setMonthly(null)}
            plan={data}
          />
          <CushionSheet
            open={cushion}
            onClose={() => setCushion(false)}
            plan={data}
          />
        </>
      )}
    </div>
  )
}

/**
 * « Matelas » (#996, block 6): how many months of expenses it covers, one
 * segment a month up to what it aims at, « 1,4 · mois sur 3 ». A row as
 * tall as an « À ranger » one, like the app's (#1553).
 */
function CushionCard({
  plan,
  onOpen,
}: {
  plan: ReservesDto
  onOpen: () => void
}) {
  const cushion = plan.reserves.find(
    (r) => r.envelopeId === plan.cushionEnvelopeId,
  )
  if (!cushion) {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="card-surface focus-visible:ring-ring flex w-full items-center gap-3 rounded-card px-3 py-2.5 text-left outline-none focus-visible:ring-2"
      >
        <span
          aria-hidden="true"
          className="bg-chart-1/15 text-chart-1 grid size-10 shrink-0 place-items-center rounded-full max-[359px]:hidden [&_svg]:size-5"
        >
          <ShieldIcon />
        </span>
        <span className="min-w-0 flex-1 truncate font-semibold">Matelas</span>
        <span className="text-primary text-sm font-semibold">Choisir</span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-5 shrink-0"
        />
      </button>
    )
  }
  const span = cushionSpan(
    cushion.totalCents,
    cushion.targetCents,
    plan.averageExpenseCents,
  )
  const months = cushionMonths(cushion.totalCents, plan.averageExpenseCents)
  return (
    <Link
      to={ROUTES.envelope}
      params={{ envelopeId: cushion.envelopeId }}
      className="card-surface focus-visible:ring-ring flex items-center gap-3 rounded-card px-3 py-2.5 outline-none focus-visible:ring-2"
    >
      <EnvelopeAvatar envelope={cushion} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="block truncate font-semibold">{cushion.name}</span>
        {span ? (
          <span aria-hidden="true" className="flex gap-1">
            {Array.from({ length: span.aimed }, (_, i) => {
              const fill = Math.min(Math.max(span.covered - i, 0), 1)
              return (
                <Meter
                  key={i}
                  value={fill}
                  max={1}
                  size="lg"
                  color={envelopeColor(cushion)}
                  className="flex-1"
                />
              )
            })}
          </span>
        ) : (
          <span className="text-muted-foreground block text-sm tabular-nums">
            {formatWholeEuros(cushion.totalCents)}
          </span>
        )}
      </span>
      {span && months !== null && (
        <span className="shrink-0 text-right">
          <span className="block text-xl font-bold tabular-nums">{months}</span>
          <span className="text-muted-foreground block text-xs whitespace-nowrap">
            mois sur {span.aimed}
          </span>
        </span>
      )}
    </Link>
  )
}

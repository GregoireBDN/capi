import { Button, Card, CardContent, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownUpIcon,
  ChevronRightIcon,
  MailPlusIcon,
  ShieldIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { PageHeader, useRegisterPageAction } from '#/components/app-shell'
import {
  CreateEnvelopeSheet,
  EnvelopeAvatar,
  OffersCard,
  envelopeColor,
} from '#/components/envelopes'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { cushionMonths, cushionSpan } from './format'
import { HistoryCard } from './HistoryCard'
import { PlanHead } from './PlanHead'
import { ReservesEmpty } from './ReservesEmpty'
import { ShareSheet } from './ShareSheet'
import { CushionSheet } from './CushionSheet'
import { Tubes } from './Tubes'
import { MonthlySheet } from './MonthlySheet'
import { OrderSheet } from './OrderSheet'
import { reservesQuery } from './queries'

/**
 * Réserves (#996, the owner's « B · Réserves »; #1075 « B · Tout dans les
 * tubes »): the savings plan, out of Patrimoine. One card: what is put
 * aside each month, then the tubes in his order, each with what it holds
 * and its part of the month, then « Nouvelle réserve ». « De côté » (what is
 * set aside in all) comes first, the cushion's row after the plan, « À
 * ranger », the history last (his order, #1075).
 */
export function ReservesPage() {
  const plan = useQuery(reservesQuery)
  const [creating, setCreating] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [monthly, setMonthly] = useState(false)
  const [cushion, setCushion] = useState(false)
  const [sharing, setSharing] = useState<ReserveDto | null>(null)
  const data = plan.data

  useRegisterPageAction({
    label: 'Nouvelle réserve',
    icon: <MailPlusIcon />,
    onSelect: () => setCreating(true),
  })

  return (
    <div className="space-y-4">
      <PageHeader
        title="Réserves"
        actions={
          data && data.reserves.length > 0
            ? [
                {
                  label: 'Matelas',
                  icon: <ShieldIcon />,
                  onSelect: () => setCushion(true),
                },
                ...(data.reserves.length > 1
                  ? [
                      {
                        label: 'Ordre',
                        icon: <ArrowDownUpIcon />,
                        onSelect: () => setOrdering(true),
                      },
                    ]
                  : []),
              ]
            : []
        }
      />

      {plan.isPending && <Skeleton className="h-80 rounded-2xl" />}
      {plan.isError && !data && (
        <Card>
          <CardContent className="flex items-center justify-between gap-3">
            <span>Impossible de charger les réserves.</span>
            <Button
              outline
              variant="secondary"
              size="sm"
              onClick={() => void plan.refetch()}
            >
              Réessayer
            </Button>
          </CardContent>
        </Card>
      )}

      {data && data.reserves.length === 0 && (
        <ReservesEmpty
          onCushion={() => setCushion(true)}
          onCreate={() => setCreating(true)}
        />
      )}

      {data && data.reserves.length > 0 && (
        <>
          <SetAsideCard plan={data} />
          <Card>
            <CardContent className="space-y-4">
              <PlanHead plan={data} onMonthly={() => setMonthly(true)} />
              <Tubes
                reserves={data.reserves}
                currentMonth={data.currentMonth}
                onShare={setSharing}
                onCreate={() => setCreating(true)}
              />
            </CardContent>
          </Card>
          <CushionCard plan={data} onOpen={() => setCushion(true)} />
        </>
      )}

      <OffersCard />

      {data && data.reserves.length > 0 && <HistoryCard plan={data} />}

      <CreateEnvelopeSheet open={creating} onOpenChange={setCreating} />
      {data && (
        <>
          <MonthlySheet
            open={monthly}
            onClose={() => setMonthly(false)}
            plan={data}
          />
          <CushionSheet
            open={cushion}
            onClose={() => setCushion(false)}
            plan={data}
          />
          <ShareSheet reserve={sharing} onClose={() => setSharing(null)} />
          <OrderSheet
            open={ordering}
            onClose={() => setOrdering(false)}
            reserves={data.reserves}
          />
        </>
      )}
    </div>
  )
}

/** « De côté » (#1075): what all the reserves hold, one figure. */
function SetAsideCard({ plan }: { plan: ReservesDto }) {
  const total = plan.reserves.reduce((sum, r) => sum + r.totalCents, 0)
  return (
    <div className="glass-card flex items-center justify-between gap-3 rounded-2xl p-4">
      <span className="text-muted-foreground">De côté</span>
      <span className="text-2xl font-bold whitespace-nowrap tabular-nums">
        {formatWholeEuros(total)}
      </span>
    </div>
  )
}

/**
 * « Matelas » (#996, block 6): how many months of expenses it covers, one
 * segment a month up to what it aims at, « 1,4 · mois sur 3 ».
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
        className="glass-card focus-visible:ring-ring flex w-full items-center gap-3 rounded-2xl p-4 text-left outline-none focus-visible:ring-2"
      >
        <span
          aria-hidden="true"
          className="bg-chart-3/15 text-chart-3 grid size-9 shrink-0 place-items-center rounded-full [&_svg]:size-4"
        >
          <ShieldIcon />
        </span>
        <span className="min-w-0 flex-1 font-semibold">Matelas</span>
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
      className="glass-card focus-visible:ring-ring flex items-center gap-3 rounded-2xl p-4 outline-none focus-visible:ring-2"
    >
      <EnvelopeAvatar envelope={cushion} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="block truncate font-semibold">{cushion.name}</span>
        {span ? (
          <span aria-hidden="true" className="flex gap-1">
            {Array.from({ length: span.aimed }, (_, i) => {
              const fill = Math.min(Math.max(span.covered - i, 0), 1)
              return (
                <span
                  key={i}
                  className="bg-muted h-2.5 flex-1 overflow-hidden rounded-full"
                >
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${fill * 100}%`,
                      background: envelopeColor(cushion),
                    }}
                  />
                </span>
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

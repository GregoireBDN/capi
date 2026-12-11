import { Button, Card, CardContent, EmptyState, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  ArrowDownUpIcon,
  DropletIcon,
  MailPlusIcon,
  ShieldIcon,
} from 'lucide-react'
import { useState } from 'react'
import type { ReservesDto } from '#/api/types.gen'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { useRegisterPageAction } from '#/components/app-shell/page-actions'
import { CreateEnvelopeSheet } from '#/components/envelopes/CreateEnvelopeSheet'
import { EnvelopeAvatar } from '#/components/envelopes/EnvelopeAvatar'
import { OffersCard } from '#/components/envelopes/OffersCard'
import { formatWholeEuros } from '#/lib/money'
import { ROUTES } from '#/lib/routes'
import { AllocationCard } from './AllocationCard'
import { cushionMonths, cushionSpan } from './format'
import { HistoryCard } from './HistoryCard'
import { ThisMonthCard } from './ThisMonthCard'
import { envelopeColor } from '#/components/envelopes/format'
import { CushionSheet } from './CushionSheet'
import { Tubes } from './Tubes'
import { MonthlySheet } from './MonthlySheet'
import { OrderSheet } from './OrderSheet'
import { reservesQuery } from './queries'

/**
 * Réserves (#996, the owner's « B · Réserves »): the savings plan, out of
 * Patrimoine. What is put aside each month flows into the tubes in his
 * order, the cushion first; each says when it will be full. Few words: the
 * monthly pill, the tubes, the cushion's months, « À ranger ».
 */
export function ReservesPage() {
  const plan = useQuery(reservesQuery)
  const [creating, setCreating] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [monthly, setMonthly] = useState(false)
  const [cushion, setCushion] = useState(false)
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
        <EmptyState
          icon={<ShieldIcon />}
          title="Rien de côté pour l’instant"
          actions={
            <>
              <CushionButton onOpen={() => setCushion(true)} />
              <Button
                variant="secondary"
                outline
                iconStart={<MailPlusIcon />}
                onClick={() => setCreating(true)}
              >
                Nouvelle réserve
              </Button>
            </>
          }
        />
      )}

      {data && data.reserves.length > 0 && (
        <>
          <ThisMonthCard plan={data} />
          <Card>
            <CardContent className="space-y-1">
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setMonthly(true)}
                  className="bg-accent text-accent-foreground focus-visible:ring-ring touch-hitbox relative inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-lg font-semibold tabular-nums outline-none focus-visible:ring-2"
                  aria-label="Mis de côté chaque mois, changer"
                >
                  <DropletIcon aria-hidden className="text-primary size-5" />
                  {data.monthlyCents !== null && data.monthlyCents > 0
                    ? `${formatWholeEuros(data.monthlyCents)} / mois`
                    : 'Combien par mois ?'}
                </button>
              </div>
              <Tubes
                reserves={data.reserves}
                currentMonth={data.currentMonth}
              />
            </CardContent>
          </Card>
          <AllocationCard plan={data} onMonthly={() => setMonthly(true)} />
          <CushionCard plan={data} onOpen={() => setCushion(true)} />
          <HistoryCard plan={data} />
        </>
      )}

      <OffersCard />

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
      <div className="flex justify-center">
        <CushionButton onOpen={onOpen} />
      </div>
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

/** « Mon matelas »: opens the cushion's sheet (an envelope, or a new one). */
function CushionButton({ onOpen }: { onOpen: () => void }) {
  return (
    <Button iconStart={<ShieldIcon />} onClick={onOpen}>
      Mon matelas
    </Button>
  )
}

import { Button, IconDisc, Meter } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { CheckIcon, ChevronRightIcon, PiggyBankIcon } from 'lucide-react'
import { useState } from 'react'
import { envelopesQuery } from '#/components/envelopes'
import type { YearAhead } from '@capi/shared/year-ahead'
import { formatWholeEuros } from '@capi/shared/money'
import { ROUTES } from '#/lib/routes'
import { SetAsideSheet } from './SetAsideSheet'
import { setAsidePlan, yearEnvelope } from '@capi/shared/set-aside'

/**
 * « Mettre de côté » (#1250): what the year's charges make a month, the
 * button that puts it in the envelope « Grosses échéances » and, once it
 * exists, what it holds. Nothing is created before the tap.
 */
export function SetAsideCard({ year }: { year: YearAhead }) {
  const envelopes = useQuery(envelopesQuery())
  const [open, setOpen] = useState(false)
  if (!envelopes.data) return null
  const envelope = yearEnvelope(envelopes.data)
  const heldCents = envelope?.totalCents ?? 0
  const plan = setAsidePlan(year, heldCents)
  return (
    <section
      aria-label="Mettre de côté"
      className="card-surface rounded-card space-y-1 p-3"
    >
      <div className="flex items-center gap-3">
        <span className="max-[359px]:hidden">
          <IconDisc color="var(--chart-savings)" size="lg">
            <PiggyBankIcon aria-hidden />
          </IconDisc>
        </span>
        <p className="min-w-0 flex-1 whitespace-nowrap">
          <span className="block font-bold tabular-nums">
            {formatWholeEuros(plan.monthlyCents)}
          </span>
          <span className="text-muted-foreground block text-xs">par mois</span>
        </p>
        {plan.nowCents > 0 ? (
          <Button className="max-[359px]:text-xs" onClick={() => setOpen(true)}>
            Mettre de côté
          </Button>
        ) : (
          <span className="flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
            <CheckIcon aria-hidden className="text-chart-delta-good size-5" />
            Tout y est
          </span>
        )}
      </div>
      {envelope && (
        <Link
          to={ROUTES.envelope}
          params={{ envelopeId: envelope.id }}
          className="focus-visible:ring-ring/50 flex min-h-11 items-center gap-3 rounded-xl no-underline outline-none focus-visible:ring-[3px]"
        >
          <span className="min-w-0 flex-1">
            <Meter
              value={heldCents}
              max={year.totalCents}
              color="var(--chart-savings)"
              label="De côté pour l’année"
            />
          </span>
          <span className="text-sm whitespace-nowrap tabular-nums">
            <b>{formatWholeEuros(heldCents)}</b> de côté
          </span>
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0"
          />
        </Link>
      )}
      <SetAsideSheet
        open={open}
        onOpenChange={setOpen}
        year={year}
        plan={plan}
        envelope={envelope}
      />
    </section>
  )
}

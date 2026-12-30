import { Button, Meter } from '@capi/ui'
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
 * key that puts it in the envelope « Grosses échéances » and, once it
 * exists, what it holds. Nothing is created before the tap. One card with
 * its key across it, under the months, as in the app (#1553).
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
      className="card-surface rounded-card space-y-2.5 p-3"
    >
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="bg-chart-savings/15 text-chart-savings grid size-10 shrink-0 place-items-center rounded-full max-[359px]:hidden [&_svg]:size-5"
        >
          <PiggyBankIcon />
        </span>
        <p className="min-w-0 flex-1">
          <span className="block font-bold tabular-nums">
            {formatWholeEuros(plan.monthlyCents)}
          </span>
          <span className="text-muted-foreground block truncate text-xs">
            par mois à mettre de côté
          </span>
        </p>
        {plan.nowCents === 0 && (
          <span className="flex items-center gap-1.5 text-sm font-medium whitespace-nowrap">
            <CheckIcon aria-hidden className="text-chart-delta-good size-5" />
            Tout y est
          </span>
        )}
      </div>
      {plan.nowCents > 0 && (
        <Button
          iconStart={<PiggyBankIcon />}
          className="w-full"
          onClick={() => setOpen(true)}
        >
          Mettre de côté
        </Button>
      )}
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

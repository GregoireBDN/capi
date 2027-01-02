import { Card, IconDisc } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { PencilIcon, PercentIcon, PlusIcon } from 'lucide-react'
import { useId, useState } from 'react'
import { formatSignedWholeEuros } from '@capi/shared/money'
import {
  currentRate,
  formatRate,
  interestBar,
} from '@capi/shared/savings-interest'
import type { AccountDto } from '#/api/types.gen'
import { interestQuery } from '#/components/account-core'
import { FigureBar } from '#/components/amount'
import { ActionPill, SectionTitle } from '#/components/shared'
import { RateSheet } from './RateSheet'

/**
 * « Intérêts » of a savings account (#2001, the owner's « Une barre »,
 * 2027-01-02): what the bank pays on 31 December as the figure, then a bar
 * of what is earned already and what is still to come. The rate is the
 * title's key; without one, the only row asks for it. Nothing on another
 * kind of account, nor on an archived one. The app's `SavingsInterest`.
 */
export function SavingsInterest({
  account,
  writable,
  today,
}: {
  account: AccountDto
  writable: boolean
  today: string
}) {
  const id = useId()
  const [editing, setEditing] = useState(false)
  const shown =
    account.type === 'savings' && writable && account.balanceCents !== null
  const interest = useQuery({ ...interestQuery(account.id), enabled: shown })
  const data = interest.data
  if (!shown || !data) return null
  const edit = () => setEditing(true)
  const rated = data.rates.length > 0
  const rate = rated ? formatRate(currentRate(data.rates, today).bps) : ''

  return (
    <section aria-labelledby={id} className="min-w-0 space-y-1.5">
      <SectionTitle
        id={id}
        title="Intérêts"
        end={
          rated && (
            <ActionPill
              full
              icon={<PencilIcon aria-hidden />}
              label={rate}
              name={`Changer le taux, ${rate}`}
              onClick={edit}
            />
          )
        }
      />
      {rated ? (
        <Card className="gap-3 p-4">
          <p className="flex flex-wrap items-baseline justify-between gap-x-3">
            <span className="font-figure text-[44px] leading-none whitespace-nowrap">
              {formatSignedWholeEuros(data.totalCents)}
            </span>
            <span className="text-muted-foreground text-sm">
              le 31 décembre
            </span>
          </p>
          <FigureBar
            bar={interestBar(data)}
            color="var(--primary)"
            label="Intérêts de l’année"
          />
        </Card>
      ) : (
        <button
          type="button"
          onClick={edit}
          className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-16 w-full items-center gap-3 px-3 py-2.5 text-left font-semibold outline-none focus-visible:ring-[3px] active:translate-y-px"
        >
          <IconDisc size="lg" tone="tint" color="var(--primary)">
            <PercentIcon />
          </IconDisc>
          <span className="min-w-0 flex-1">Ajouter le taux</span>
          <PlusIcon aria-hidden className="text-primary size-5 shrink-0" />
        </button>
      )}
      <RateSheet
        open={editing}
        onOpenChange={setEditing}
        account={account}
        interest={data}
        today={today}
      />
    </section>
  )
}

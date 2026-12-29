import { cn, SETTING_GROUP_CLASS, SETTING_ROW_CLASS } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import {
  CheckIcon,
  ChevronRightIcon,
  HistoryIcon,
  MailOpenIcon,
  WandSparklesIcon,
} from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { toast } from '#/lib/toast'
import type { ReserveDto, ReservesDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { AmountCard } from '#/components/amount'
import {
  AmountStepper,
  EnvelopeAvatar,
  envelopeColor,
  envelopeErrorMessage,
} from '#/components/envelopes'
import { saveTarget } from '#/components/savings'
import { HalfFormSheet } from '#/components/sheets'
import { formatWholeEuros } from '@capi/shared/money'
import { monthPart } from '@capi/shared/reserves'
import { ROUTES } from '#/lib/routes'
import {
  afterReservesChanged,
  reservesKey,
  setReserveAllocation,
} from './queries'

const MONTH_STEP_CENTS = 50_00
const SHARE_STEP_CENTS = 10_00

/** What the panel opens on: the month's amount, or one reserve's part. */
export type MonthlyTarget = 'month' | ReserveDto

/**
 * « Chaque mois » (#996, #1075; one half panel since #1274): the amount put
 * aside each month as the big figure between − / + (#1273, #1556), then what each reserve gets of it. A row opens that
 * reserve's part in the same panel, where a tap on the reserve's card opens
 * it straight away; ‹ goes to the month. Each amount is saved on its own.
 */
export function MonthlySheet({
  target,
  onClose,
  plan,
}: {
  /** null, the panel is closed. */
  target: MonthlyTarget | null
  onClose: () => void
  plan: ReservesDto
}) {
  const id = useId()
  const [reserve, setReserve] = useState<ReserveDto | null>(null)
  const [month, setMonth] = useState('')
  const [share, setShare] = useState('')

  function openShare(next: ReserveDto) {
    setReserve(next)
    setShare(centsToInput(next.plannedCents))
  }
  useEffect(() => {
    if (target === null) return
    setMonth(centsToInput(Math.max(plan.monthlyCents ?? 0, 0)))
    if (target === 'month') setReserve(null)
    else openShare(target)
    // Only when it opens: saving a part keeps the month being typed.
  }, [target])

  const toMonth = () => setReserve(null)
  const monthForm = useMonthForm(plan, month, onClose)
  const shareForm = useShareForm(
    reserve,
    share,
    target === 'month' ? toMonth : onClose,
  )

  return (
    <HalfFormSheet
      open={target !== null}
      onClose={onClose}
      {...(reserve
        ? {
            ...shareForm,
            onBack: toMonth,
            title: reserve.name,
            description: `Ce que ${reserve.name} reçoit chaque mois`,
          }
        : {
            ...monthForm,
            title: 'Chaque mois',
            description: 'Le montant mis de côté chaque mois',
          })}
    >
      {reserve ? (
        <AmountCard id={`${id}-share`} note="par mois">
          <AmountStepper
            big
            id={`${id}-share`}
            label={`Ce que ${reserve.name} reçoit chaque mois`}
            stepCents={SHARE_STEP_CENTS}
            color={envelopeColor(reserve)}
            value={share}
            onChange={setShare}
          />
        </AmountCard>
      ) : (
        <>
          <AmountCard id={`${id}-month`} note="par mois">
            <AmountStepper
              big
              id={`${id}-month`}
              label="Mis de côté chaque mois"
              stepCents={MONTH_STEP_CENTS}
              minCents={MONTH_STEP_CENTS}
              color="var(--primary)"
              value={month}
              onChange={setMonth}
            />
          </AmountCard>
          <ShareRows reserves={plan.reserves} onOpen={openShare} />
        </>
      )}
    </HalfFormSheet>
  )
}

/**
 * The month's amount: « Mois dernier » clears the owner's, the plan then
 * follows what was moved to savings in the last complete month.
 */
function useMonthForm(plan: ReservesDto, amount: string, onSaved: () => void) {
  const queryClient = useQueryClient()
  const cents = parseEurosToCents(amount)
  const save = useMutation({
    mutationFn: (value: number | null) => saveTarget(value),
    onSuccess: async () => {
      await afterReservesChanged(queryClient)
      toast.success('Plan enregistré')
      onSaved()
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })
  const moved = plan.lastMoved?.movedCents ?? 0
  return {
    loading: save.isPending,
    disabled: cents === null || cents <= 0,
    onSubmit: () => save.mutate(cents),
    second:
      plan.monthlyIsTarget && moved > 0
        ? {
            icon: HistoryIcon,
            label: `Mois dernier · ${formatWholeEuros(moved)}`,
            name: `Comme le mois dernier, ${formatWholeEuros(moved)}`,
            variant: 'secondary' as const,
            onClick: () => save.mutate(null),
          }
        : undefined,
  }
}

/**
 * A reserve's part of each month: « Automatique » gives the choice back to
 * the plan (its pace to its date, or what flows down to it), « Voir
 * l’enveloppe » opens the envelope.
 */
function useShareForm(
  reserve: ReserveDto | null,
  amount: string,
  onSaved: () => void,
) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const cents = parseEurosToCents(amount)
  const save = useMutation({
    mutationFn: (value: number | null) =>
      setReserveAllocation(reserve!.envelopeId, value),
    onSuccess: (next) => {
      queryClient.setQueryData(reservesKey, next)
      onSaved()
    },
    onError: (error) => toast.error(envelopeErrorMessage(error)),
  })
  return {
    loading: save.isPending,
    disabled: cents === null || cents < 0,
    onSubmit: () => save.mutate(cents),
    second: [
      {
        icon: MailOpenIcon,
        label: 'Voir l’enveloppe',
        variant: 'secondary' as const,
        onClick: () =>
          void navigate({
            to: ROUTES.envelope,
            params: { envelopeId: reserve!.envelopeId },
          }),
      },
      ...(reserve?.shareIsOwn
        ? [
            {
              icon: WandSparklesIcon,
              label: 'Automatique',
              variant: 'secondary' as const,
              onClick: () => save.mutate(null),
            },
          ]
        : []),
    ],
  }
}

/** What each reserve gets of the month, one row each. */
function ShareRows({
  reserves,
  onOpen,
}: {
  reserves: readonly ReserveDto[]
  onOpen: (reserve: ReserveDto) => void
}) {
  if (reserves.length === 0) return null
  return (
    <ul aria-label="Part de chaque réserve" className={SETTING_GROUP_CLASS}>
      {reserves.map((reserve) => (
        <li key={reserve.envelopeId}>
          <button
            type="button"
            onClick={() => onOpen(reserve)}
            className={cn(
              SETTING_ROW_CLASS,
              'rounded-control mx-1.5 min-h-[56px] w-[calc(100%-0.75rem)] gap-2 px-1.5 text-[16px]',
            )}
          >
            <EnvelopeAvatar envelope={reserve} />
            <span className="line-clamp-2 min-w-0 flex-1 leading-tight break-normal">
              {reserve.name}
            </span>
            <span className="text-muted-foreground shrink-0 whitespace-nowrap tabular-nums">
              {monthPart(reserve) ?? (
                <CheckIcon aria-label="pleine" className="size-[18px]" />
              )}
            </span>
            <ChevronRightIcon
              aria-hidden="true"
              className="text-muted-foreground size-[18px] shrink-0"
            />
          </button>
        </li>
      ))}
    </ul>
  )
}

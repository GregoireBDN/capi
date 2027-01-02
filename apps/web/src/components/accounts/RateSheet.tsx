import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { QUESTIONS } from '@capi/shared/questions'
import {
  formatRate,
  parseRate,
  RATE_MAX_BPS,
  rateDraft,
  rateFacts,
  rateInput,
  rateSince,
  rateStep,
  saysNothingNew,
} from '@capi/shared/savings-interest'
import type { AccountDto, AccountInterestDto } from '#/api/types.gen'
import {
  accountKeys,
  removeRate,
  saveRate,
  snapshotErrorMessage,
} from '#/components/account-core'
import { accountBadge } from '#/components/shared'
import { MoneySheet } from '#/components/sheets'
import { toast } from '#/lib/toast'

/**
 * The rate of a savings account, in the money panels' half panel (#2001): a
 * rate and the day it starts, which may be later this year. The rates typed
 * before are under it: a tap opens one to correct or delete it.
 */
export function RateSheet({
  open,
  onOpenChange,
  account,
  interest,
  today,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account: AccountDto
  interest: AccountInterestDto
  today: string
}) {
  const queryClient = useQueryClient()
  const { rates, paidOn } = interest
  const [draft, setDraft] = useState(() => rateDraft(rates, today))
  const [confirmOpen, setConfirmOpen] = useState(false)
  // Each opening starts on the rate of today.
  useEffect(() => {
    if (open) setDraft(rateDraft(rates, today))
    // The rates read again after a save must not move an open form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const done = (message: string) => (next: AccountInterestDto) => {
    queryClient.setQueryData(accountKeys.interest(account.id), next)
    setConfirmOpen(false)
    onOpenChange(false)
    toast.success(message)
  }
  const onError = (error: unknown) => toast.error(snapshotErrorMessage(error))
  const save = useMutation({
    mutationFn: (bps: number) => saveRate(account.id, draft.day, bps),
    onSuccess: (next, bps) => done(`Taux : ${formatRate(bps)}`)(next),
    onError,
  })
  const remove = useMutation({
    mutationFn: () => removeRate(account.id, draft.day),
    onSuccess: done('Taux supprimé'),
    onError,
  })
  const bps = parseRate(draft.rate)
  const saved = rates.find((rate) => rate.effectiveFrom === draft.day)

  return (
    <>
      <MoneySheet
        open={open}
        onClose={() => onOpenChange(false)}
        title="Taux"
        description="Le taux du livret et le jour où il commence"
        badge={accountBadge(account.type)}
        name={account.name}
        gesture="Taux par an"
        facts={rateFacts(account.balanceCents, draft.rate)}
        amount={{
          label: 'Taux par an, en pour cent',
          value: draft.rate,
          onChange: (rate) => setDraft((before) => ({ ...before, rate })),
          rate: {
            maxCents: RATE_MAX_BPS,
            step: rateStep(draft.rate, (rate) =>
              setDraft((before) => ({ ...before, rate })),
            ),
          },
        }}
        day={{
          label: 'Depuis le',
          value: draft.day,
          onChange: (day) => setDraft((before) => ({ ...before, day })),
          today,
          max: paidOn,
        }}
        disabled={bps === null || saysNothingNew(rates, draft.day, bps)}
        loading={save.isPending}
        second={
          saved && {
            icon: Trash2Icon,
            label: 'Supprimer',
            variant: 'danger' as const,
            onClick: () => setConfirmOpen(true),
          }
        }
        onSubmit={() => bps !== null && save.mutate(bps)}
      >
        {rates.some((rate) => rate.effectiveFrom !== draft.day) && (
          <ul className="space-y-1.5" aria-label="Taux">
            {rates.map((rate) => (
              <li key={rate.effectiveFrom}>
                <button
                  type="button"
                  aria-current={rate.effectiveFrom === draft.day}
                  onClick={() =>
                    setDraft({
                      rate: rateInput(rate.bps),
                      day: rate.effectiveFrom,
                    })
                  }
                  className="card-surface rounded-control focus-visible:ring-ring/50 flex min-h-[48px] w-full items-center justify-between gap-3 px-4 text-left text-[17px] outline-none focus-visible:ring-[3px] active:translate-y-px"
                >
                  <span className="text-muted-foreground">
                    {rateSince(rate.effectiveFrom, today)}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatRate(rate.bps)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </MoneySheet>
      {saved && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          question={QUESTIONS.rate(formatRate(saved.bps))}
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </>
  )
}

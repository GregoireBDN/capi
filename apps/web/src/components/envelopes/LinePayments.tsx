import { cn, Input, SETTING_GROUP_CLASS } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { transactionsControllerList } from '#/api'
import type { EnvelopeDetailDto, EstimateLineDto } from '#/api/types.gen'
import { formatShortDay } from '@capi/shared/period'
import { formatWholeEuros } from '@capi/shared/money'
import { SheetScroll } from '#/components/sheets'
import { unwrap } from '#/lib/queries'
import {
  afterEnvelopesChanged,
  envelopeErrorMessage,
  envelopeKeys,
  linkLinePayment,
  unlinkLinePayment,
} from './queries'

/** Recent expenses offered to mark as paid for a line. */
const PICK_LIMIT = 15

const PAGE = 'basis-0! px-4 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))]'
const ROW =
  'rounded-control mx-1.5 flex min-h-[56px] w-[calc(100%-0.75rem)] items-center gap-2.5 px-1.5 text-[16px]'

/** Shows the envelope as the server answered it, then what reads it. */
function useShown(envelopeId: string) {
  const queryClient = useQueryClient()
  return (detail: EnvelopeDetailDto) => {
    queryClient.setQueryData(envelopeKeys.detail(envelopeId), detail)
    return afterEnvelopesChanged(queryClient)
  }
}

/** An expense: its name over its day, its amount. */
function Expense({
  label,
  day,
  cents,
}: {
  label: string
  day: string
  cents: number
}) {
  const year = new Date().getFullYear().toString()
  return (
    <>
      <span className="min-w-0 flex-1 py-1.5 text-left leading-tight">
        <span className="block truncate">{label}</span>
        <span className="text-muted-foreground block text-[14px]">
          {formatShortDay(day, year)}
        </span>
      </span>
      <span className="shrink-0 font-semibold whitespace-nowrap tabular-nums">
        {formatWholeEuros(cents)}
      </span>
    </>
  )
}

/**
 * « Déjà payé », a page of an estimate line's panel (after #940, a page
 * since #1273): the expenses paid for it, ✕ stops counting one, and « Une
 * dépense payée » turns to the page where one is picked. The owner's part
 * counts, and the envelope's money need not have paid it.
 */
export function PaidPage({
  envelope,
  line,
  onPick,
}: {
  envelope: EnvelopeDetailDto
  line: EstimateLineDto
  onPick: () => void
}) {
  const shown = useShown(envelope.id)
  const unlink = useMutation({
    mutationFn: (transactionId: string) =>
      unlinkLinePayment(envelope.id, transactionId),
    onSuccess: shown,
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
  return (
    <SheetScroll className={cn(PAGE, 'space-y-2')}>
      {line.payments.length > 0 && (
        <ul
          aria-label="Déjà payé"
          className={cn(SETTING_GROUP_CLASS, 'py-1.5')}
        >
          {line.payments.map((payment) => (
            <li key={payment.transactionId} className={cn(ROW, 'pr-0')}>
              <span
                aria-hidden
                className="flat-fill text-chart-delta-good grid size-9 shrink-0 place-items-center rounded-full max-[360px]:hidden"
                style={{ ['--fill' as string]: 'var(--chart-delta-good)' }}
              >
                <CheckIcon className="size-4" strokeWidth={3} />
              </span>
              <Expense
                label={payment.label}
                day={payment.bookingDate}
                cents={payment.paidCents}
              />
              <button
                type="button"
                aria-label={`Ne plus compter ${payment.label}`}
                disabled={unlink.isPending}
                onClick={() => unlink.mutate(payment.transactionId)}
                className="text-muted-foreground focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 disabled:opacity-50 [&_svg]:size-4"
              >
                <XIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <button
        type="button"
        onClick={onPick}
        className="text-primary focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl px-2 text-[16px] font-medium outline-none focus-visible:ring-2"
      >
        <span className="bg-primary/10 grid size-9 place-items-center rounded-full">
          <PlusIcon className="size-4" />
        </span>
        Une dépense payée
      </button>
    </SheetScroll>
  )
}

/** The latest expenses, searchable; a tap counts one as paid for the line. */
export function PickPaidPage({
  envelope,
  line,
  onPicked,
}: {
  envelope: EnvelopeDetailDto
  line: EstimateLineDto
  /** One was counted: back to « Déjà payé ». */
  onPicked: () => void
}) {
  const shown = useShown(envelope.id)
  const [q, setQ] = useState('')
  const link = useMutation({
    mutationFn: (transactionId: string) =>
      linkLinePayment(envelope.id, line.id, transactionId),
    onSuccess: async (detail) => {
      onPicked()
      await shown(detail)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
  const expenses = useQuery({
    queryKey: ['transactions', 'list', 'line-payment-pick', q],
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: {
            kind: 'expense',
            limit: PICK_LIMIT,
            ...(q.trim() ? { q: q.trim() } : {}),
          },
          throwOnError: false,
        }),
      ),
  })
  const counted = new Set(line.payments.map((own) => own.transactionId))
  const rows = (expenses.data?.items ?? []).filter((t) => !counted.has(t.id))

  return (
    <SheetScroll className={cn(PAGE, 'space-y-3')}>
      <div className="relative">
        <SearchIcon
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
        />
        <Input
          aria-label="Chercher une dépense"
          placeholder="Chercher"
          value={q}
          autoComplete="off"
          className="pl-9"
          onChange={(event) => setQ(event.target.value)}
        />
      </div>
      {rows.length > 0 ? (
        <ul aria-label="Dépenses" className={cn(SETTING_GROUP_CLASS, 'py-1.5')}>
          {rows.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                disabled={link.isPending}
                onClick={() => link.mutate(t.id)}
                className={cn(
                  ROW,
                  'hover:bg-muted/60 focus-visible:ring-ring/50 outline-none focus-visible:ring-[3px] disabled:opacity-50',
                )}
              >
                <Expense
                  label={t.merchant?.trim() || t.rawLabel}
                  day={t.bookingDate}
                  cents={-t.amountCents}
                />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        expenses.data && (
          <p className="text-muted-foreground px-1 text-[16px]">
            Aucune dépense.
          </p>
        )
      )}
    </SheetScroll>
  )
}

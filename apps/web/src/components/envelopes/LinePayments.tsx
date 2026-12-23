import { Input } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { transactionsControllerList } from '#/api'
import type { EnvelopeDetailDto, EstimateLineDto } from '#/api/types.gen'
import { formatShortDay } from '@capi/shared/period'
import { formatWholeEuros } from '@capi/shared/money'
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

/**
 * « Déjà payé » in an estimate line's sheet (after #940): the expenses paid
 * for it (« acompte refuges ✓ 141 € », ✕ unmarks one), and « + Une dépense
 * payée » to pick a recent expense, searchable. The owner's part counts, and
 * the envelope's money need not have paid it.
 */
export function LinePayments({
  envelope,
  line,
}: {
  envelope: EnvelopeDetailDto
  /** None for a line not saved yet: nothing to show. */
  line: EstimateLineDto | undefined
}) {
  if (!line) return null
  return <SavedLinePayments envelope={envelope} line={line} />
}

function SavedLinePayments({
  envelope,
  line,
}: {
  envelope: EnvelopeDetailDto
  line: EstimateLineDto
}) {
  const queryClient = useQueryClient()
  const [picking, setPicking] = useState(false)
  const done = (detail: EnvelopeDetailDto) => {
    queryClient.setQueryData(envelopeKeys.detail(envelope.id), detail)
    return afterEnvelopesChanged(queryClient)
  }
  const link = useMutation({
    mutationFn: (transactionId: string) =>
      linkLinePayment(envelope.id, line.id, transactionId),
    onSuccess: async (detail) => {
      setPicking(false)
      await done(detail)
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
  const unlink = useMutation({
    mutationFn: (transactionId: string) =>
      unlinkLinePayment(envelope.id, transactionId),
    onSuccess: done,
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
  const year = new Date().getFullYear().toString()

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Déjà payé</p>
      {line.payments.length > 0 && (
        <ul className="space-y-1.5">
          {line.payments.map((payment) => (
            <li
              key={payment.transactionId}
              className="flat-fill flex min-h-11 items-center gap-2 rounded-xl py-1 pr-1 pl-3 text-sm"
              style={{ ['--fill' as string]: 'var(--chart-delta-good)' }}
            >
              <CheckIcon
                aria-hidden
                className="text-chart-delta-good size-4 shrink-0"
                strokeWidth={3}
              />
              <span className="min-w-0 flex-1 truncate">{payment.label}</span>
              <span className="text-muted-foreground text-xs whitespace-nowrap">
                {formatShortDay(payment.bookingDate, year)}
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {formatWholeEuros(payment.paidCents)}
              </span>
              <button
                type="button"
                aria-label={`Ne plus compter ${payment.label}`}
                disabled={unlink.isPending}
                onClick={() => unlink.mutate(payment.transactionId)}
                className="text-muted-foreground focus-visible:ring-ring grid size-11 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 [&_svg]:size-4"
              >
                <XIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      {picking ? (
        <ExpensePicker
          exclude={new Set(line.payments.map((p) => p.transactionId))}
          disabled={link.isPending}
          onPick={(id) => link.mutate(id)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setPicking(true)}
          className="text-primary focus-visible:ring-ring flex min-h-11 items-center gap-3 rounded-xl px-1 text-sm font-medium outline-none focus-visible:ring-2"
        >
          <span className="bg-primary/10 grid size-9 place-items-center rounded-full">
            <PlusIcon className="size-4" />
          </span>
          Une dépense payée
        </button>
      )}
    </div>
  )
}

/** The latest expenses, searchable; a tap marks one as paid for the line. */
function ExpensePicker({
  exclude,
  disabled,
  onPick,
}: {
  exclude: Set<string>
  disabled: boolean
  onPick: (transactionId: string) => void
}) {
  const [q, setQ] = useState('')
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
  const year = new Date().getFullYear().toString()
  const rows = (expenses.data?.items ?? []).filter((t) => !exclude.has(t.id))

  return (
    <div className="space-y-2">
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
      <ul className="max-h-72 space-y-1 overflow-y-auto">
        {rows.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onPick(t.id)}
              className="hover:bg-accent focus-visible:ring-ring flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-sm outline-none focus-visible:ring-2 disabled:opacity-50"
            >
              <span className="min-w-0 flex-1 truncate">
                {t.merchant?.trim() || t.rawLabel}
              </span>
              <span className="text-muted-foreground text-xs whitespace-nowrap">
                {formatShortDay(t.bookingDate, year)}
              </span>
              <span className="font-semibold whitespace-nowrap tabular-nums">
                {formatWholeEuros(-t.amountCents)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

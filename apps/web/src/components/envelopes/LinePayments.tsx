import { Button, cn, ItemRow, SearchField, SETTING_GROUP_CLASS } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { transactionsControllerList } from '#/api'
import type { EnvelopeDetailDto, EstimateLineDto } from '#/api/types.gen'
import { tickChanges } from '@capi/shared/estimate'
import { formatShortDay } from '@capi/shared/period'
import { formatWholeEuros } from '@capi/shared/money'
import { displayLabel } from '@capi/shared/transaction-labels'
import {
  FORM_SHEET_KEY,
  FormSheetFooter,
  SheetScroll,
} from '#/components/sheets'
import { SubscriptionMark } from '#/components/subscriptions'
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

interface Offered {
  id: string
  label: string
  day: string
  cents: number
}

/** The expenses offered: those already counted first, then the latest. */
function useOffered(line: EstimateLineDto, search: string) {
  const expenses = useQuery({
    queryKey: ['transactions', 'list', 'line-payment-pick', search],
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: {
            kind: 'expense',
            limit: PICK_LIMIT,
            ...(search ? { q: search } : {}),
          },
          throwOnError: false,
        }),
      ),
  })
  const own: Offered[] = line.payments.map((payment) => ({
    id: payment.transactionId,
    label: payment.label,
    day: payment.bookingDate,
    cents: payment.paidCents,
  }))
  const counted = own.map(({ id }) => id)
  const latest = (expenses.data?.items ?? [])
    .filter(({ id }) => !counted.includes(id))
    .map((expense) => ({
      id: expense.id,
      label: displayLabel(expense),
      day: expense.bookingDate,
      cents: -expense.amountCents,
    }))
  const words = search.toLocaleLowerCase('fr')
  return {
    read: expenses.data !== undefined,
    rows: [
      ...own.filter(({ label }) =>
        label.toLocaleLowerCase('fr').includes(words),
      ),
      ...latest,
    ],
  }
}

/** « Valider »: what was ticked is counted, what was unticked no more. */
function useKeepTicks(
  envelopeId: string,
  line: EstimateLineDto,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (ticked: ReadonlySet<string>) => {
      const { add, remove } = tickChanges(
        line.payments.map((own) => own.transactionId),
        ticked,
      )
      let detail: EnvelopeDetailDto | undefined
      for (const id of remove) detail = await unlinkLinePayment(envelopeId, id)
      for (const id of add)
        detail = await linkLinePayment(envelopeId, line.id, id)
      return detail
    },
    onSuccess: (detail) => {
      if (detail) {
        queryClient.setQueryData(envelopeKeys.detail(envelopeId), detail)
        onDone()
        return afterEnvelopesChanged(queryClient)
      }
      onDone()
    },
    onError: (e) => toast.error(envelopeErrorMessage(e)),
  })
}

/**
 * « Déjà payé », a page of an estimate line's panel (#1706, the owner's « On
 * coche »): the latest expenses, searchable; a tick counts one as paid for
 * the line, « Valider » keeps the ticks. The owner's part counts, and the
 * envelope's money need not have paid it.
 */
export function PaidPage({
  envelopeId,
  line,
  color,
  onDone,
}: {
  envelopeId: string
  /** As it was when the page opened: a tick never moves its line. */
  line: EstimateLineDto
  /** The line's own. */
  color: string
  onDone: () => void
}) {
  const [search, setSearch] = useState('')
  const [ticked, setTicked] = useState<ReadonlySet<string>>(
    () => new Set(line.payments.map((own) => own.transactionId)),
  )
  const { rows, read } = useOffered(line, search.trim())
  const keep = useKeepTicks(envelopeId, line, onDone)
  const turn = (id: string) => {
    const next = new Set(ticked)
    if (!next.delete(id)) next.add(id)
    setTicked(next)
  }
  return (
    <>
      <SheetScroll className="basis-0! space-y-3 px-4 pt-1 pb-2">
        <SearchField
          aria-label="Chercher une dépense"
          placeholder="Chercher une dépense"
          autoComplete="off"
          value={search}
          onValueChange={setSearch}
        />
        {rows.length > 0 ? (
          <ul aria-label="Dépenses" className={SETTING_GROUP_CLASS}>
            {rows.map((row) => (
              <li key={row.id} className="px-1.5">
                <ExpenseTick
                  expense={row}
                  color={color}
                  ticked={ticked.has(row.id)}
                  onTurn={() => turn(row.id)}
                />
              </li>
            ))}
          </ul>
        ) : (
          read && (
            <p className="text-muted-foreground text-center text-[16px]">
              Aucune dépense.
            </p>
          )
        )}
      </SheetScroll>
      <FormSheetFooter>
        <Button
          type="button"
          className={FORM_SHEET_KEY}
          loading={keep.isPending}
          onClick={() => keep.mutate(ticked)}
        >
          {!keep.isPending && <CheckIcon aria-hidden strokeWidth={2.6} />}
          Valider
        </Button>
      </FormSheetFooter>
    </>
  )
}

/** An expense: its name over its day, its amount, a round tick. */
function ExpenseTick({
  expense,
  color,
  ticked,
  onTurn,
}: {
  expense: Offered
  color: string
  ticked: boolean
  onTurn: () => void
}) {
  const year = new Date().getFullYear().toString()
  return (
    <ItemRow
      role="checkbox"
      aria-checked={ticked}
      chevron="none"
      onClick={onTurn}
      leading={<SubscriptionMark name={expense.label} color={color} />}
      title={expense.label}
      wrapTitle
      subtitle={formatShortDay(expense.day, year)}
      amount={formatWholeEuros(expense.cents)}
      trailing={
        <span
          aria-hidden
          className={cn(
            'grid size-[26px] shrink-0 place-items-center rounded-full',
            ticked
              ? 'bg-done text-done-foreground'
              : 'ring-muted-foreground/40 ring-2 ring-inset',
          )}
        >
          {ticked && <CheckIcon className="size-[16px]" strokeWidth={3} />}
        </span>
      }
    />
  )
}

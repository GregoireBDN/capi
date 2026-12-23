import { Button, DateField, Field, FieldLabel, Input, Skeleton } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { transactionsControllerList } from '#/api'
import type { ReceivableDto, TransactionDto } from '#/api/types.gen'
import { centsToInput, parseEurosToCents } from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { displayLabel } from '@capi/shared/transaction-labels'
import { currentDay } from '@capi/shared/calendar'
import { formatCalendarDate, formatCents } from '@capi/shared/money'
import { unwrap } from '#/lib/queries'

/** What is still free on a transfer: not linked, not shared. */
function freeOn(transaction: TransactionDto): number {
  const linked = transaction.repayments.reduce((s, r) => s + r.amountCents, 0)
  // Shares take room on their own side: owed on money out, owed by the
  // owner on money in (#950).
  const side = transaction.amountCents < 0 ? 'owed_to_me' : 'i_owe'
  const shared =
    transaction.accountId === null
      ? 0
      : transaction.shares
          .filter((s) => s.direction === side)
          .reduce((s, r) => s + r.amountCents, 0)
  return Math.abs(transaction.amountCents) - linked - shared
}

/** `YYYY-MM-DD` `days` before `day`, without time zones. */
function daysBefore(day: string, days: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d - days))
  return date.toISOString().slice(0, 10)
}

/**
 * The transfers that can repay the item: money in (or out, for what the
 * owner owes) on his accounts since a little before the expense, with room
 * left, newest first. A tap links what is left on the item, at most what is
 * free on the transfer.
 */
export function TransferPicker({
  item,
  pending,
  onPick,
}: {
  item: ReceivableDto
  pending: boolean
  onPick: (transaction: TransactionDto, amountCents: number) => void
}) {
  const incoming = item.direction === 'owed_to_me'
  const from = daysBefore(item.bookingDate, 7)
  const list = useQuery({
    queryKey: ['transactions', 'repayment-candidates', from],
    queryFn: () =>
      unwrap(
        transactionsControllerList({
          query: { from, limit: 100, sort: 'date_desc' },
          throwOnError: false,
        }),
      ),
  })
  if (list.isPending) return <Skeleton className="h-32 w-full rounded-xl" />
  const candidates = (list.data?.items ?? []).filter(
    (t) =>
      t.accountId !== null &&
      t.id !== item.transactionId &&
      t.splits.length === 0 &&
      (incoming ? t.amountCents > 0 : t.amountCents < 0) &&
      freeOn(t) > 0,
  )
  if (candidates.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {incoming
          ? 'Aucun virement reçu depuis la dépense. Importez le relevé, ou choisissez « Réglé autrement ».'
          : 'Aucun virement envoyé depuis la dépense. Importez le relevé, ou choisissez « Réglé autrement ».'}
      </p>
    )
  }
  return (
    <ul className="space-y-1">
      {candidates.map((transaction) => {
        const amount = Math.min(item.leftCents, freeOn(transaction))
        return (
          <li key={transaction.id}>
            <button
              type="button"
              disabled={pending}
              onClick={() => onPick(transaction, amount)}
              className="hover:bg-muted/60 flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-sm"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {displayLabel(transaction)}
                </span>
                <span className="text-muted-foreground block text-xs">
                  {formatCalendarDate(transaction.bookingDate)} ·{' '}
                  {formatCents(Math.abs(transaction.amountCents))}
                </span>
              </span>
              <span className="text-xs whitespace-nowrap tabular-nums">
                lier {formatCents(amount)}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** « Réglé autrement »: cash or in kind, on a day, without a transfer. */
export function SettledOtherwise({
  item,
  pending,
  onSave,
}: {
  item: ReceivableDto
  pending: boolean
  onSave: (amountCents: number, paidOn: string, note: string | null) => void
}) {
  const today = currentDay()
  const [amount, setAmount] = useState(centsToInput(item.leftCents))
  const [paidOn, setPaidOn] = useState(today)
  const [note, setNote] = useState('')
  const cents = parseEurosToCents(amount) ?? 0
  const over = cents > item.leftCents
  const ok = cents > 0 && !over && paidOn !== '' && paidOn <= today
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (ok) onSave(cents, paidOn, note.trim() || null)
      }}
    >
      <p className="text-muted-foreground text-sm">
        En espèces ou en nature : rien ne passe par vos comptes.
      </p>
      <Field data-invalid={over}>
        <FieldLabel htmlFor="settled-amount">Montant</FieldLabel>
        <AmountField
          id="settled-amount"
          aria-invalid={over || undefined}
          value={amount}
          onValueChange={setAmount}
        />
        {over && (
          <p className="text-destructive text-xs">
            Plus que ce qui reste dû ({formatCents(item.leftCents)})
          </p>
        )}
      </Field>
      <Field>
        <FieldLabel htmlFor="settled-day">Jour</FieldLabel>
        <DateField
          id="settled-day"
          title="Jour"
          max={today}
          value={paidOn}
          onChange={setPaidOn}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="settled-note">Note</FieldLabel>
        <Input
          id="settled-note"
          placeholder="Facultatif (« en espèces »)"
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </Field>
      <Button type="submit" className="w-full" disabled={!ok} loading={pending}>
        Enregistrer
      </Button>
    </form>
  )
}

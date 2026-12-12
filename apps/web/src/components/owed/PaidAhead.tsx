import { Button, CategoryIcon } from '@capi/ui'
import { CheckIcon, HandCoinsIcon, UserIcon } from 'lucide-react'
import type { ExpectedRepaymentDto } from '#/api/types.gen'
import { formatCents } from '#/lib/money'
import { ContactAvatar } from './ContactAvatar'
import { OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'

/**
 * What they paid ahead for shared charges not booked yet (#1038), in all,
 * with the day of the first one; null when nothing is.
 */
export function paidAhead(
  expected: readonly ExpectedRepaymentDto[],
): { cents: number; date: string } | null {
  const ahead = expected.filter(
    (item) => item.receivableId === null && item.receivedCents > 0,
  )
  if (ahead.length === 0) return null
  return {
    cents: ahead.reduce((sum, item) => sum + item.receivedCents, 0),
    date: ahead.map((item) => item.date).sort()[0],
  }
}

/** Their shared charges of the month not booked nor paid ahead yet. */
export function toCome(
  expected: readonly ExpectedRepaymentDto[],
): ExpectedRepaymentDto[] {
  return expected.filter(
    (item) =>
      item.receivableId === null && item.expectedCents > item.receivedCents,
  )
}

/**
 * Nothing open either way (the owner's « C · Proposé tout seul », #1038):
 * the two faces, « ✓ Tout est réglé » only when nothing is to come either
 * (#1070: else a muted « ✓ 0 € aujourd'hui », the charges below), and what
 * they paid ahead as one green pill « ✓ 46,82 € réglé d'avance · 31 déc. ».
 */
export function Settled({
  name,
  ahead,
  coming,
}: {
  name: string
  ahead: { cents: number; date: string } | null
  coming: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <Faces name={name} />
      {coming ? (
        <p className="text-muted-foreground flex items-center gap-1 text-sm font-medium">
          <CheckIcon aria-hidden className="size-4" />
          <span className="tabular-nums">0 €</span> aujourd’hui
        </p>
      ) : (
        <p
          className={`flex items-center gap-2 text-lg font-semibold ${OWED_TONE}`}
        >
          <span className="inline-flex size-7 items-center justify-center rounded-full bg-emerald-500 text-white">
            <CheckIcon aria-hidden className="size-4" />
          </span>
          Tout est réglé
        </p>
      )}
      {ahead && (
        <p
          className={`inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 rounded-full bg-emerald-500/12 px-4 py-2 text-sm ${OWED_TONE}`}
        >
          <CheckIcon aria-hidden className="size-4" />
          <span className="font-semibold tabular-nums">
            {shortCents(ahead.cents)}
          </span>
          <span>réglé d’avance · {shortDay(ahead.date)}</span>
        </p>
      )}
    </div>
  )
}

/** The owner and them, side by side. */
function Faces({ name }: { name: string }) {
  return (
    <span aria-hidden className="flex items-center">
      <span className="bg-primary text-primary-foreground ring-card inline-flex size-12 items-center justify-center rounded-full ring-2">
        <UserIcon className="size-6" />
      </span>
      <ContactAvatar
        name={name}
        className="ring-card -ml-3 size-12 text-base ring-2"
      />
    </span>
  )
}

/**
 * « À venir » (#1070, the owner's « A · Balance »): their shared charges of
 * the month still to come as stacked category icons, the day of the first
 * one, the sum, and « Régler d'avance » at hand.
 */
export function ComingUp({
  charges,
  onPayAhead,
}: {
  charges: readonly ExpectedRepaymentDto[]
  onPayAhead: () => void
}) {
  const cents = charges.reduce(
    (sum, item) => sum + item.expectedCents - item.receivedCents,
    0,
  )
  const first = charges.map((item) => item.date).sort()[0]
  return (
    <div className="space-y-3">
      <div
        className="flex items-center gap-3"
        aria-label={`À venir le ${shortDay(first)} : ${charges.map((c) => c.name).join(', ')}, ${formatCents(cents)}`}
        role="group"
      >
        <span
          aria-hidden
          // Left out on a narrow phone: the words and the sum keep the room.
          className="hidden shrink-0 -space-x-2.5 @[340px]:flex"
        >
          {charges.slice(0, 3).map((charge) => (
            <CategoryIcon
              key={`${charge.recurringItemId}:${charge.month}`}
              icon={charge.categoryIcon ?? undefined}
              color={charge.categoryColor}
              className="ring-card ring-2"
            />
          ))}
        </span>
        <span aria-hidden className="min-w-0 flex-1 text-sm">
          <span className="block truncate font-medium">À venir</span>
          <span className="text-muted-foreground block truncate">
            {shortDay(first)}
          </span>
        </span>
        <span
          aria-hidden
          className="text-base font-bold whitespace-nowrap tabular-nums @[340px]:text-lg"
        >
          {formatCents(cents)}
        </span>
      </div>
      <Button
        type="button"
        className="w-full"
        iconStart={<HandCoinsIcon />}
        onClick={onPayAhead}
      >
        Régler d’avance
      </Button>
    </div>
  )
}

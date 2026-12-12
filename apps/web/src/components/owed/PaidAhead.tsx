import { CheckIcon, UserIcon } from 'lucide-react'
import type { ExpectedRepaymentDto } from '#/api/types.gen'
import { ContactAvatar } from './ContactAvatar'
import { OWED_TONE, shortCents } from './DebtArrows'

/** « 31 déc. ». */
function shortDay(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)))
}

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

/**
 * Nothing open either way (the owner's « C · Proposé tout seul », #1038):
 * « ✓ Tout est réglé », the two faces, and what they paid ahead as one
 * green pill « ✓ 46,82 € réglé d'avance · 31 déc. ».
 */
export function Settled({
  name,
  ahead,
}: {
  name: string
  ahead: { cents: number; date: string } | null
}) {
  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <p
        className={`flex items-center gap-2 text-lg font-semibold ${OWED_TONE}`}
      >
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-emerald-500 text-white">
          <CheckIcon aria-hidden className="size-4" />
        </span>
        Tout est réglé
      </p>
      <span aria-hidden className="flex items-center">
        <span className="bg-primary text-primary-foreground ring-card inline-flex size-12 items-center justify-center rounded-full ring-2">
          <UserIcon className="size-6" />
        </span>
        <ContactAvatar
          name={name}
          className="ring-card -ml-3 size-12 text-base ring-2"
        />
      </span>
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

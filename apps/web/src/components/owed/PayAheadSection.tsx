import { Button, CategoryIcon, Checkbox, cn } from '@capi/ui'
import { CalendarClockIcon, CheckIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  AdvanceItemDto,
  ExpectedRepaymentDto,
  RepaymentOptionsDto,
} from '#/api/types.gen'
import { formatCalendarDate, formatCents } from '#/lib/money'
import { OWED_TONE } from './DebtArrows'

/** What it reads and writes of the editor's repayment draft. */
interface AheadDraft {
  link: { items: readonly { amountCents: number }[] } | null
  unlinkAdvances: string[]
  advance: {
    splitId?: string
    items: (AdvanceItemDto & { name: string; contactName: string })[]
  } | null
}

const keyOf = (charge: ExpectedRepaymentDto) =>
  `${charge.recurringItemId}:${charge.month}`
const leftOf = (charge: ExpectedRepaymentDto) =>
  charge.expectedCents - charge.receivedCents
/** « 31 déc. » */
const shortDay = (date: string) =>
  formatCalendarDate(date).replace(/\s\d{4}$/, '')

/**
 * « Prévu » in « On me rembourse » (#1038): money in that pays a person's
 * shared charges before they are booked. What it already paid ahead, with
 * « Délier », then their charges still to come, ticked when nothing else of
 * theirs is open and they fit in the transfer, and « Réglé d'avance ».
 * Changes the editor's draft only, saved by « Enregistrer » (#435).
 */
export function PayAheadSection<TDraft extends AheadDraft>({
  options,
  draft,
  onChange,
  onDone,
}: {
  options: RepaymentOptionsDto
  draft: TDraft
  onChange: (draft: TDraft) => void
  onDone: () => void
}) {
  const charges = options.expected
  const pendingLinks = (draft.link?.items ?? []).reduce(
    (sum, item) => sum + item.amountCents,
    0,
  )
  const freed = options.advances
    .filter((a) => draft.unlinkAdvances.includes(a.id))
    .reduce((sum, a) => sum + a.amountCents, 0)
  const available = options.availableCents + freed - pendingLinks
  const total = charges.reduce((sum, c) => sum + leftOf(c), 0)
  const [checked, setChecked] = useState<Set<string>>(() => {
    const inDraft = draft.advance?.items.map(
      (i) => `${i.recurringItemId}:${i.month}`,
    )
    if (inDraft?.length) return new Set(inDraft)
    return options.items.length === 0 && total > 0 && total <= available
      ? new Set(charges.map(keyOf))
      : new Set()
  })
  if (charges.length === 0 && options.advances.length === 0) return null

  const ticked = charges.filter((c) => checked.has(keyOf(c)))
  const sum = ticked.reduce((s, c) => s + leftOf(c), 0)
  function toggleUnlink(id: string) {
    onChange({
      ...draft,
      unlinkAdvances: draft.unlinkAdvances.includes(id)
        ? draft.unlinkAdvances.filter((other) => other !== id)
        : [...draft.unlinkAdvances, id],
    })
  }
  function payAhead() {
    onChange({
      ...draft,
      advance:
        ticked.length === 0
          ? null
          : {
              ...(options.splitId ? { splitId: options.splitId } : {}),
              items: ticked.map((charge) => ({
                recurringItemId: charge.recurringItemId,
                month: charge.month,
                amountCents: leftOf(charge),
                name: charge.name,
                contactName: charge.contactName,
              })),
            },
    })
    onDone()
  }
  return (
    <section className="space-y-2 pt-3" aria-label="Réglé d’avance">
      {options.advances.map((advance) => {
        const dropped = draft.unlinkAdvances.includes(advance.id)
        return (
          <p
            key={advance.id}
            className="flex min-h-11 flex-wrap items-center gap-x-3 text-sm"
          >
            <span
              className={cn(
                'inline-flex min-w-0 flex-1 items-center gap-1.5 break-normal',
                dropped && 'text-muted-foreground line-through',
              )}
            >
              <CheckIcon aria-hidden className="size-4 text-emerald-600" />
              {advance.name} · {formatCents(advance.amountCents)}
            </span>
            <Button
              type="button"
              size="sm"
              ghost
              variant="secondary"
              onClick={() => toggleUnlink(advance.id)}
            >
              {dropped ? 'Garder' : 'Délier'}
            </Button>
          </p>
        )
      })}
      {charges.length > 0 && (
        <>
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
            <CalendarClockIcon aria-hidden className="size-4" />
            Prévu
          </p>
          <ul>
            {charges.map((charge) => {
              const id = `ahead-${keyOf(charge)}`
              return (
                <li key={id}>
                  <label
                    htmlFor={id}
                    className="flex min-h-12 items-center gap-3"
                  >
                    <Checkbox
                      id={id}
                      checked={checked.has(keyOf(charge))}
                      onCheckedChange={() =>
                        setChecked((before) => {
                          const next = new Set(before)
                          if (!next.delete(keyOf(charge)))
                            next.add(keyOf(charge))
                          return next
                        })
                      }
                    />
                    <CategoryIcon
                      icon={charge.categoryIcon ?? undefined}
                      color={charge.categoryColor}
                    />
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="block font-medium break-normal">
                        {charge.name}
                      </span>
                      <span className="text-muted-foreground block text-xs">
                        {shortDay(charge.date)}
                      </span>
                    </span>
                    <span
                      className={`text-sm font-semibold tabular-nums ${OWED_TONE}`}
                    >
                      {formatCents(leftOf(charge))}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <Button
            type="button"
            className="w-full"
            iconStart={<CheckIcon />}
            disabled={sum === 0 || sum > available}
            onClick={payAhead}
          >
            {sum > available
              ? `${formatCents(sum - available)} de plus que le virement`
              : sum === 0
                ? 'Réglé d’avance'
                : `Réglé d’avance ${formatCents(sum)}`}
          </Button>
        </>
      )}
    </section>
  )
}

import { cn } from '@capi/ui'
import { formatCents } from '#/lib/money'
import { OWE_TONE, shortCents } from './DebtArrows'

/**
 * Who owes whom today as one thick bar that says it (#1179, the owner's
 * « B · Grand chiffre + barre », like Budget's and the dashboard's talk
 * bars): what they owe in solid green from the left, « ← 565,88 € » written
 * in it; what he owes in pale orange at the end, « 492 € → ». Each part as
 * wide as its share, never narrower than its words; one way alone fills the
 * bar. Under it, which way each side goes. What is still to come is not in
 * it (#1028; the owner disliked it hatched in the bar): `ComingRow`.
 */
export function OwedTalkBar({
  name,
  owedToMeCents,
  iOweCents,
}: {
  name: string
  owedToMeCents: number
  iOweCents: number
}) {
  const total = owedToMeCents + iOweCents
  if (total === 0) return null
  const share = (cents: number) => `${cents / total} 1 0%`
  const both = owedToMeCents > 0 && iOweCents > 0
  const sentence = [
    owedToMeCents > 0 && `${name} vous doit ${formatCents(owedToMeCents)}`,
    iOweCents > 0 && `vous lui devez ${formatCents(iOweCents)}`,
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <div data-slot="owed-talk-bar" className="space-y-1.5">
      <p className="sr-only">{sentence}.</p>
      <div
        aria-hidden
        className="bg-card flex h-11 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)]"
      >
        {owedToMeCents > 0 && (
          <span
            className="flex min-w-max items-center rounded-2xl bg-emerald-600 px-3 text-white dark:bg-emerald-500 dark:text-emerald-950"
            style={{ flex: share(owedToMeCents) }}
          >
            {both && '← '}
            {shortCents(owedToMeCents)}
          </span>
        )}
        {iOweCents > 0 && (
          <span
            className={cn(
              'flex min-w-max items-center rounded-2xl bg-orange-500/25 px-3',
              both && 'justify-end',
              OWE_TONE,
            )}
            style={{ flex: share(iOweCents) }}
          >
            {shortCents(iOweCents)}
            {both && ' →'}
          </span>
        )}
      </div>
      <p
        aria-hidden
        className="text-muted-foreground flex justify-between gap-3 px-1 text-xs"
      >
        {owedToMeCents > 0 && <span className="truncate">{name} → vous</span>}
        {iOweCents > 0 && <span className="truncate">vous → {name}</span>}
      </p>
    </div>
  )
}

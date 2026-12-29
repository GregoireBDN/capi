import {
  balanceDeck,
  COMPARISON_TINTS,
  deckNames,
} from '@capi/shared/source-comparison'
import { IconDisc } from '@capi/ui'
import { CheckIcon, ScaleIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { ComparedMonthDto } from '#/api'

/** The cards seen under the first one: how far in, and how faded. */
const BEHIND = [
  { inset: 12, foot: 7, tint: COMPARISON_TINTS.behind[0] },
  { inset: 24, foot: 0, tint: COMPARISON_TINTS.behind[1] },
]

/**
 * What differs of one kind, as a pile of cards (the owner's « Piles de
 * cartes », #1526): how many, their name and the first of them on the card on
 * top, up to two others showing under it. A tap opens the list.
 */
function Deck({
  figure,
  cards,
  icon,
  title,
  line,
  label,
  onOpen,
}: {
  /** How many, or a ✓ when there is nothing to look at. */
  figure: ReactNode
  /** How many cards the pile stands for: it shows three at most. */
  cards: number
  icon: ReactNode
  title: string
  line: string
  label: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onOpen}
      className="focus-visible:ring-ring/50 relative block w-full rounded-[1.25rem] pb-[14px] text-left outline-none focus-visible:ring-[3px] active:scale-[0.98] motion-safe:transition-transform"
    >
      {BEHIND.slice(0, Math.max(0, cards - 1))
        .reverse()
        .map(({ inset, foot, tint }) => (
          <span
            key={inset}
            aria-hidden
            className="absolute h-[56px] rounded-[1.15rem]"
            style={{
              insetInline: inset,
              bottom: foot,
              background: `color-mix(in oklab, var(--primary) ${tint}%, var(--background))`,
            }}
          />
        ))}
      <span className="card-surface relative flex items-center gap-3 rounded-[1.25rem] px-3 py-2 max-[350px]:gap-2">
        <span className="font-figure grid min-w-[52px] shrink-0 place-items-center text-[48px] leading-none max-[350px]:min-w-[40px]">
          {figure}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block leading-tight font-semibold whitespace-nowrap max-[350px]:text-[17px]">
            {title}
          </span>
          <span className="text-muted-foreground block truncate text-[0.68rem]">
            {line}
          </span>
        </span>
        <IconDisc color="var(--primary)" tone="tint" size="lg">
          {icon}
        </IconDisc>
      </span>
    </button>
  )
}

/** The operations that differ: how many, and who the first ones are with. */
export function DifferenceDeck({
  icon,
  title,
  names,
  onOpen,
}: {
  icon: ReactNode
  title: string
  /** Who each operation is with: as many as the pile counts. */
  names: readonly string[]
  onOpen: () => void
}) {
  return (
    <Deck
      figure={names.length}
      cards={names.length}
      icon={icon}
      title={title}
      line={deckNames(names)}
      label={`${title}, ${names.length}`}
      onOpen={onOpen}
    />
  )
}

/** The months whose balance is off, or a ✓ when every one agrees. */
export function BalanceDeck({
  months,
  thisYear,
  onOpen,
}: {
  months: readonly ComparedMonthDto[]
  thisYear: string
  onOpen: () => void
}) {
  const { off, title, line, label } = balanceDeck(months, thisYear)
  return (
    <Deck
      figure={
        off > 0 ? (
          off
        ) : (
          <CheckIcon
            className="my-[6px] size-[36px]"
            strokeWidth={3.2}
            aria-hidden
          />
        )
      }
      cards={off}
      icon={<ScaleIcon />}
      title={title}
      line={line}
      label={label}
      onOpen={onOpen}
    />
  )
}

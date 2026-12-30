import { CategoryIcon } from '@capi/ui'
import type { FigureBar as Bar } from '@capi/shared/figure-bar'
import type { ReactNode } from 'react'
import { FigureBar } from '#/components/amount'

/** Colour of a row without one. */
const NO_COLOR = 'var(--primary)'

export interface VividBlockProps {
  /** The row's name (category, income, shared line). */
  name: string
  /** Right after the name: a small mark (« suivi pendant le mois »'s pin). */
  nameAside?: ReactNode
  icon: string | null
  color: string | null
  /**
   * The tall bar under the name, with its amounts (what is paid in the fill,
   * what is left at its end, #1814); or another bar (a shared line's two
   * colours).
   */
  bar: Bar | ReactNode
  /** At the end of the name's line: the target « 450 € », a pill. */
  end: ReactNode
  /** The row's meter, read by screen readers. */
  meter: { label: string; now: number; max: number; text: string }
  /** What the row's tap does, and its name. */
  onOpen: () => void
  openLabel: string
  /** Under the row, in the same white block (subscriptions, who paid). */
  children?: ReactNode
  'data-status'?: string
}

/**
 * One item of Budget as a block of its own (E, the owner's « B2 · Tiroir
 * sous la rangée », then « A · Barre sous le nom », 2026-12-15, then
 * « Barre avec les montants », 2026-12-30, #1814): a white card, the
 * category's icon, the name and `end` on one line, a tall bar in the row's
 * colour under them that carries what is paid and what is left; `children` under it in the
 * same card. Nothing spills out of the row, however small the share. The
 * row is one button that sinks a little under the finger.
 */
export function VividBlock({
  name,
  nameAside,
  icon,
  color,
  bar,
  end,
  meter,
  onOpen,
  openLabel,
  children,
  'data-status': status,
}: VividBlockProps) {
  return (
    <li
      data-status={status}
      className="card-surface min-w-0 overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        aria-label={openLabel}
        onClick={onOpen}
        className="focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl py-3 pr-3.5 pl-3 text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-inset active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <CategoryIcon icon={icon} color={color} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1">
              <span className="min-w-0 truncate text-sm font-semibold">
                {name}
              </span>
              {nameAside}
            </span>
            <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
              {end}
            </span>
          </span>
          <span
            role="meter"
            aria-label={meter.label}
            aria-valuemin={0}
            aria-valuemax={meter.max}
            aria-valuenow={meter.now}
            aria-valuetext={meter.text}
            className="mt-2 block"
          >
            {isFigureBar(bar) ? (
              <FigureBar size="row" bar={bar} color={color ?? NO_COLOR} />
            ) : (
              bar
            )}
          </span>
        </span>
      </button>
      {children && (
        <div className="space-y-1.5 px-4 pt-0.5 pb-3">{children}</div>
      )}
    </li>
  )
}

const isFigureBar = (bar: Bar | ReactNode): bar is Bar =>
  typeof bar === 'object' && bar !== null && 'said' in bar

/**
 * A row's target, alone beside its name: the bar says the rest.
 */
export function TargetAmount({ children }: { children: ReactNode }) {
  return (
    <span className="text-muted-foreground font-semibold">
      <span className="sr-only">sur </span>
      {children}
    </span>
  )
}

/**
 * A budget's amount: what is left, the word « reste » said to screen
 * readers only (the owner, 2026-12-18, #1090: never shown on screen).
 */
export function LeftAmount({ children }: { children: ReactNode }) {
  return (
    <span>
      <span className="sr-only">reste </span>
      {children}
    </span>
  )
}

/**
 * « ↑ 3 € » in a small amber pill: a block over its target (the owner's
 * « A · Rangée vide, pastille », 2026-12-15: the block stays white, no
 * big fill that alarms; #959, amber, never red).
 */
export function OverPill({ amount }: { amount: string }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-[color-mix(in_oklab,var(--chart-over)_22%,var(--card))] py-0.5 pr-2 pl-1.5 font-bold text-amber-800 dark:text-amber-200 [&_svg]:size-3.5">
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="m5 12 7-7 7 7" />
        <path d="M12 19V5" />
      </svg>
      {amount}
      <span className="sr-only"> dépassés</span>
    </span>
  )
}

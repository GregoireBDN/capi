import { CategoryIcon, Meter } from '@capi/ui'
import type { ReactNode } from 'react'

/** Colour of a row without one. */
const NO_COLOR = 'var(--primary)'

export interface VividBlockProps {
  /** The row's name (category, income, shared line). */
  name: string
  /** Right after the name: a small mark (« suivi pendant le mois »'s pin). */
  nameAside?: ReactNode
  icon: string | null
  color: string | null
  /** How far the bar under the name fills, 0 to 1 (what is paid, received). */
  share: number
  /** A landmark on the bar, as a share of it (a budget's 80 %, #1090). */
  mark?: number
  /** The bar's colour; the row's colour by default. */
  fill?: string
  /** In place of the bar: another one (a shared line's two colours). */
  bar?: ReactNode
  /** At the end of the row: « 138 € / 450 € », a pill. */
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
 * sous la rangée », then « A · Barre sous le nom », 2026-12-15): a white
 * card, the category's icon, the name and `end` on one line, a thin bar of
 * what is paid in the row's colour under them; `children` under it in the
 * same card. Nothing spills out of the row, however small the share. The
 * row is one button that sinks a little under the finger.
 */
export function VividBlock({
  name,
  nameAside,
  icon,
  color,
  share,
  mark,
  fill,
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
      className="glass-card min-w-0 overflow-hidden rounded-2xl"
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
            className="mt-1.5 block"
          >
            {bar ?? (
              <Meter
                value={share}
                max={1}
                mark={mark}
                color={fill ?? color ?? NO_COLOR}
              />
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

/**
 * A budget's amount with a tiny grey « reste » set just above it (the
 * owner's « C · Mini mot au-dessus », #1090): the amount says what it is
 * without taking width from the name.
 */
export function LeftAmount({ children }: { children: ReactNode }) {
  return (
    // The word floats over the amount, in the row's top padding: the row
    // keeps its height and the name its line.
    <span className="relative inline-block">
      <span className="text-muted-foreground absolute right-0 bottom-full text-[0.625rem] leading-none font-normal">
        reste<span className="sr-only"> </span>
      </span>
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

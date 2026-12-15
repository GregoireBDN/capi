import { CategoryIcon } from '@capi/ui'
import type { ReactNode } from 'react'

/** Colour of a row without one. */
const NO_COLOR = 'var(--primary)'

export interface VividBlockProps {
  /** The row's name (category, income, shared line). */
  name: string
  icon: string | null
  color: string | null
  /** How far the row fills from the left, 0 to 1 (0: white). */
  share: number
  /** The fill's colour; the row's colour by default. */
  fill?: string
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
 * sous la rangée », 2026-12-15, like the dashboard's « Budgets suivis »): a
 * white card whose top row fills from the left with a vivid tint
 * (`vivid-fill`) as far as `share`, the icon on a white disc, the name and
 * `end` on it; `children` under it in the same card. The row is one button
 * that sinks a little under the finger.
 */
export function VividBlock({
  name,
  icon,
  color,
  share,
  fill,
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
        className="focus-visible:ring-ring/50 relative isolate flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-2xl py-3 pr-3.5 pl-2 text-left outline-none transition-transform duration-150 ease-out focus-visible:ring-[3px] focus-visible:ring-inset active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <span
          role="meter"
          aria-label={meter.label}
          aria-valuemin={0}
          aria-valuemax={meter.max}
          aria-valuenow={meter.now}
          aria-valuetext={meter.text}
          className="absolute inset-0 -z-10 overflow-hidden rounded-2xl"
        >
          {share > 0 && (
            <span
              className="vivid-fill absolute inset-y-0 left-0 block rounded-2xl transition-[width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
              style={{
                // At least the icon's width, so a nearly empty row still
                // shows a round end.
                width: `max(${Math.min(share, 1) * 100}%, 2.6rem)`,
                ['--fill' as string]: fill ?? color ?? NO_COLOR,
              }}
            />
          )}
        </span>
        {/* On the tint, the icon sits on a white disc of its own. */}
        <span className="bg-card grid size-[32px] shrink-0 place-items-center rounded-full">
          <CategoryIcon
            icon={icon}
            color={color}
            className="size-[32px] rounded-full [&_svg]:size-[16px]"
          />
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">
          {name}
        </span>
        <span className="shrink-0 text-sm whitespace-nowrap tabular-nums">
          {end}
        </span>
      </button>
      {children && (
        <div className="space-y-1.5 px-4 pt-1.5 pb-3">{children}</div>
      )}
    </li>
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

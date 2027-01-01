import { figureWidth } from '@capi/shared/amounts'
import { ChevronRightIcon } from 'lucide-react'
import * as React from 'react'

import { HIDDEN_AMOUNT } from '../lib/discreet'
import { cn } from '../lib/utils'

/* ============================================================================
 * TYPES
 * ========================================================================= */

type AnswerTone = 'good' | 'bad' | 'warning' | 'neutral'

type AnswerFigureProps = Omit<React.ComponentProps<'section'>, 'children'> & {
  /**
   * A few words naming the figure: « Reste à dépenser », « Épargné ».
   * Left out only where a card's title already names it.
   */
  label?: React.ReactNode
  /**
   * What a phone's page header calls the figure once it has gone under it
   * (`data-head-figure`, #1838), on a page of several: « Patrimoine ».
   */
  headName?: string
  /**
   * The figure itself, already formatted (and masked by the money
   * formatters in « Mode discret »). A string is shown in whole euros
   * (« 1 248,60 € » reads « 1 249 € »); the rows under it keep the cents.
   * Never wraps.
   */
  value: React.ReactNode
  /**
   * Keeps the cents of a string `value`: an amount to transfer, which the
   * person types as it is written (a person's refund).
   */
  exact?: boolean
  /**
   * Its colour: green, a calm red (#959), or the text's. Never amber: a
   * warning is said by what sits under it, the figure stays ink.
   */
  tone?: AnswerTone
  /** 56px at the top of a page, 50px inside a card. */
  size?: 'page' | 'card'
  /** How far the month goes, under the figure: a `FigurePill`. */
  pill?: React.ReactNode
  /**
   * A few muted words right after the figure, on its line (« 8 735 € par
   * an »); under it when they don't fit. Never in the folded header.
   */
  beside?: React.ReactNode
  /** Something beside the figure, at its end: a ring, an avatar. */
  aside?: React.ReactNode
  /**
   * Makes the label and the figure one button with a chevron, opening
   * what the figure is made of (a payslip, the monthly amount).
   */
  onOpen?: () => void
  /** The button's accessible name, when `onOpen` is set. */
  openLabel?: string
  /** What goes under the figure: a bar, its legend, a button. */
  children?: React.ReactNode
}

const TONE: Record<AnswerTone, string> = {
  good: 'text-chart-delta-good',
  bad: 'text-chart-delta-bad',
  warning: 'text-foreground',
  neutral: 'text-foreground',
}

/* ============================================================================
 * FIGURE
 * ========================================================================= */

const AMOUNT =
  /^([^\d]*?)(\d[\d\s\u00a0\u202f]*)(?:,(\d{1,2}))?([\s\u00a0\u202f]*€)?$/u
const GROUPS = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/**
 * A formatted amount in whole euros, rounded half up (#1162):
 * « 1 248,60 € » → « 1 249 € », « −0,40 € » → « 0 € ». The thousands gap is
 * a no-break space, which the figure's face has (it lacks the narrow one).
 * Anything else (a count, a percentage, a dash, a hidden amount) comes
 * back as it is.
 */
export function wholeEuros(text: string): string {
  const match = AMOUNT.exec(text)
  if (!match?.[4]) return text
  const [, sign, digits, cents] = match
  let euros = Number(digits.replace(/\D/g, ''))
  if (cents && Number(cents.padEnd(2, '0')) >= 50) euros += 1
  const shown = GROUPS.format(euros).replace(/[\s\u202f]/gu, '\u00a0')
  return `${euros === 0 ? '' : sign}${shown}\u00a0€`
}

/**
 * The size of a figure that shares its line (#1896): smaller as it grows, so
 * it never goes under what is beside it, on a narrow phone with a long date
 * (« 10 819 € », « Au 22 déc. 2026 »). Its container is then the room left,
 * hence `vw` for the size it has alone on its line.
 */
export function besideSize(text: string, size: 'page' | 'card'): string {
  const alone = size === 'page' ? '56px, 18vw - 8px' : '50px, 16vw - 7px'
  return `min(${alone}, ${(97 / figureWidth(text)).toFixed(1)}cqi)`
}

/** The figure's text, in whole euros (#1162). */
function FigureText({
  value,
  exact,
}: {
  value: React.ReactNode
  exact?: boolean
}) {
  if (typeof value !== 'string') return <>{value}</>
  // « Mode discret »: the hidden amount's glyph lives in the regular sans
  // only, at its normal width.
  if (value.includes(HIDDEN_AMOUNT))
    return <span className="font-sans">{value}</span>
  return <>{exact ? value : wholeEuros(value)}</>
}

/* ============================================================================
 * COMPONENT
 * ========================================================================= */

/**
 * Answer Figure
 * The one big figure of a screen that answers its question (#434, the
 * owner's « A. Le chiffre réponse »; direction E #1089, #1162): a few muted
 * words, the figure in narrow Instrument Sans (`font-figure`, whole euros),
 * how far the month
 * goes in a small pill, then what explains it. It sits on the page, never in
 * a card of its own (« Sans cartes en haut », #1086); inside a card it is
 * `size="card"`. One per screen; every other figure stays in the sans.
 */
function AnswerFigure({
  label,
  headName,
  value,
  exact,
  tone = 'neutral',
  size = 'page',
  pill,
  beside,
  aside,
  onOpen,
  openLabel,
  className,
  children,
  ...props
}: AnswerFigureProps) {
  // A button keeps a chevron beside its figure too: sized on the section.
  const shares = Boolean(aside) && !onOpen && typeof value === 'string'
  const figure = (
    <span
      data-slot="answer-figure-value"
      data-head-figure
      data-head-name={headName}
      className={cn(
        'font-figure block whitespace-nowrap',
        // Sized on its column, so a long figure never leaves it at 320px.
        size === 'page' ? 'text-[min(56px,18cqi)]' : 'text-[min(50px,16cqi)]',
        TONE[tone],
      )}
      style={
        shares
          ? { fontSize: besideSize(exact ? value : wholeEuros(value), size) }
          : undefined
      }
    >
      <FigureText value={value} exact={exact} />
    </span>
  )
  const head = (
    <>
      {label && (
        <span className="text-muted-foreground block text-[0.75rem] leading-snug">
          {label}
        </span>
      )}
      {beside ? (
        <span className="flex flex-wrap items-baseline gap-x-3">
          {figure}
          <span className="text-muted-foreground text-sm whitespace-nowrap tabular-nums">
            {beside}
          </span>
        </span>
      ) : (
        figure
      )}
    </>
  )
  return (
    <section
      data-slot="answer-figure"
      data-size={size}
      className={cn('@container space-y-3', className)}
      {...props}
    >
      <div className="flex items-center gap-3">
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={openLabel}
            className="focus-visible:ring-ring/50 -m-1 flex min-w-0 flex-1 items-end gap-2 rounded-2xl p-1 text-left outline-none focus-visible:ring-[3px]"
          >
            <span className="min-w-0">{head}</span>
            <ChevronRightIcon
              aria-hidden
              className="text-muted-foreground mb-[0.6em] size-5 shrink-0"
            />
          </button>
        ) : (
          <div className={cn('min-w-0 flex-1', shares && '@container')}>
            {head}
          </div>
        )}
        {aside && <div className="shrink-0">{aside}</div>}
      </div>
      {pill}
      {children}
    </section>
  )
}

/* ============================================================================
 * PILL
 * ========================================================================= */

type FigurePillProps = Omit<React.ComponentProps<'span'>, 'children'> & {
  /** How much of the month the data covers, 0 to 1: the dot fills with it. */
  fill: number
  /** The pill's few words: « au 13 déc. · mois en cours ». */
  children: React.ReactNode
  /** The whole sentence, for screen readers and the tooltip. */
  sentence?: string
}

/**
 * Figure Pill
 * How far a month's figures go, under the big figure (#1089, Impeccable's
 * « partial month not shown »): a dot filling like a clock with the days
 * known, and « au 13 déc. ». Shown only while the month is partial or empty.
 */
function FigurePill({
  fill,
  sentence,
  className,
  children,
  ...props
}: FigurePillProps) {
  const share = Math.round(Math.min(Math.max(fill, 0), 1) * 100)
  return (
    <span
      data-slot="figure-pill"
      title={sentence}
      className={cn(
        'bg-month-band text-muted-foreground inline-flex w-fit max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.7rem] whitespace-nowrap',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden
        data-fill={share}
        className="size-[0.6rem] shrink-0 rounded-full"
        style={{
          background: `conic-gradient(var(--primary) ${share}%, color-mix(in oklch, var(--primary) 22%, transparent) 0)`,
        }}
      />
      <span aria-hidden={sentence ? true : undefined} className="truncate">
        {children}
      </span>
      {sentence && <span className="sr-only">{sentence}</span>}
    </span>
  )
}

export {
  AnswerFigure,
  type AnswerFigureProps,
  type AnswerTone,
  FigurePill,
  type FigurePillProps,
}

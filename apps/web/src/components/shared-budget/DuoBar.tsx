import { cn, SplitBar, textOn } from '@capi/ui'
import type { DuoBar as Duo } from '@capi/shared/figure-bar'
import { barTextSize } from '#/components/amount'

/** Colours of the two members (#562): the user blue, the other violet. */
export const MEMBER_COLOR = {
  me: 'var(--chart-1)',
  partner: 'var(--chart-7)',
} as const

/**
 * A shared line's bar (#562, the owner's « A · Onglet »): the user's part
 * then the other's, against the target. Past the target, a mark shows
 * where it was; no mark for the even pace (the owner's rule, 2026-12-30:
 * no landmark on a gauge), as in the app.
 */
export function DuoBar({
  meCents,
  partnerCents,
  targetCents,
  className,
}: {
  meCents: number
  partnerCents: number
  targetCents: number
  className?: string
}) {
  const me = Math.max(0, meCents)
  const partner = Math.max(0, partnerCents)
  return (
    <SplitBar
      data-slot="duo-bar"
      className={cn('h-2.5', className)}
      gap={false}
      total={Math.max(targetCents, me + partner, 1)}
      parts={[
        { key: 'me', value: me, color: MEMBER_COLOR.me },
        { key: 'partner', value: partner, color: MEMBER_COLOR.partner },
      ]}
      marks={
        me + partner > targetCents
          ? [{ key: 'target', value: targetCents, color: 'var(--chart-over)' }]
          : []
      }
    />
  )
}

/**
 * A shared line's bar in a row (#1814): the same tall bar as an own
 * budget, « Toi 416 € » then « Alex 381 € » in their colours and what is
 * left at its end, so no legend is needed under it. The row around it says
 * the figures to readers.
 */
export function DuoRowBar({ bar: { parts, rest, restSize } }: { bar: Duo }) {
  const side = 'flex min-w-max items-center px-[0.7em]'
  return (
    <span className="@container block">
      <span
        aria-hidden
        data-slot="duo-row-bar"
        className="bg-muted text-muted-foreground flex min-h-[36px] overflow-hidden rounded-[13px] font-semibold whitespace-nowrap tabular-nums"
        style={{
          fontSize: barTextSize(
            [...parts.map((part) => part.text), rest],
            17,
            22,
          ),
        }}
      >
        {parts.map((part, index) => (
          <span
            key={part.key}
            className={cn(
              side,
              index === 0 && 'rounded-l-[13px]',
              index === parts.length - 1 && 'rounded-r-[13px]',
            )}
            style={{
              flex: `${part.size} 1 0%`,
              backgroundColor: MEMBER_COLOR[part.key],
              color: textOn(MEMBER_COLOR[part.key]),
            }}
          >
            {part.text}
          </span>
        ))}
        {restSize > 0 && (
          <span
            className={cn(side, 'justify-end')}
            style={{ flex: `${restSize} 1 0%` }}
          >
            {rest}
          </span>
        )}
      </span>
    </span>
  )
}

/** The two members' initials on their colours, overlapping (#562). */
export function MemberPair({
  me,
  partner,
  className,
}: {
  me: string
  partner: string
  className?: string
}) {
  return (
    <span aria-hidden className={cn('flex shrink-0 -space-x-1', className)}>
      {(
        [
          ['me', me],
          ['partner', partner],
        ] as const
      ).map(([member, name]) => (
        <span
          key={member}
          className="ring-card grid size-5 place-items-center rounded-full text-[0.5rem] font-semibold text-white ring-2"
          style={{ background: MEMBER_COLOR[member] }}
        >
          {name.slice(0, 1).toUpperCase()}
        </span>
      ))}
    </span>
  )
}

import { cn, SplitBar } from '@capi/ui'

/** Colours of the two members (#562): the user blue, the other violet. */
export const MEMBER_COLOR = {
  me: 'var(--chart-1)',
  partner: 'var(--chart-7)',
} as const

/**
 * A shared line's bar (#562, the owner's « A · Onglet »): the user's part
 * then the other's, against the target. Past the target, a red mark shows
 * where it was; in a partial month, a thin mark shows the even pace.
 * `mark80` adds a budget's landmark where 80 % is spent (#1090).
 */
export function DuoBar({
  meCents,
  partnerCents,
  targetCents,
  paceCents = null,
  mark80 = false,
  className,
}: {
  meCents: number
  partnerCents: number
  targetCents: number
  paceCents?: number | null
  mark80?: boolean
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
      marks={[
        ...(me + partner > targetCents
          ? [{ key: 'target', value: targetCents, color: 'var(--chart-over)' }]
          : mark80 && targetCents > 0
            ? [{ key: '80', value: Math.round(targetCents * 0.8) }]
            : []),
        ...(paceCents !== null ? [{ key: 'pace', value: paceCents }] : []),
      ]}
    />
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

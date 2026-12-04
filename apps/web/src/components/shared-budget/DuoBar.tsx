import { cn } from '@capi/ui'

/** Colours of the two members (#562): the user blue, the other violet. */
export const MEMBER_COLOR = {
  me: 'var(--chart-1)',
  partner: 'var(--chart-7)',
} as const

/**
 * A shared line's bar (#562, the owner's « A · Onglet »): the user's part
 * then the other's, against the target. Past the target, a red mark shows
 * where it was; in a partial month, a thin mark shows the even pace.
 */
export function DuoBar({
  meCents,
  partnerCents,
  targetCents,
  paceCents = null,
  className,
}: {
  meCents: number
  partnerCents: number
  targetCents: number
  paceCents?: number | null
  className?: string
}) {
  const me = Math.max(0, meCents)
  const partner = Math.max(0, partnerCents)
  const scale = Math.max(targetCents, me + partner, 1)
  const at = (cents: number) => `${(cents / scale) * 100}%`
  return (
    <div
      aria-hidden
      data-slot="duo-bar"
      className={cn(
        'bg-muted relative flex h-2.5 overflow-hidden rounded-full',
        className,
      )}
    >
      <span style={{ width: at(me), background: MEMBER_COLOR.me }} />
      <span style={{ width: at(partner), background: MEMBER_COLOR.partner }} />
      {me + partner > targetCents && (
        <span
          className="bg-chart-over absolute inset-y-0 w-0.5"
          style={{ left: at(targetCents) }}
        />
      )}
      {paceCents !== null && (
        <span
          className="bg-foreground/60 absolute inset-y-0 w-0.5"
          style={{ left: at(paceCents) }}
        />
      )}
    </div>
  )
}

/** A member's colour dot, for legends. */
export function MemberDot({ member }: { member: 'me' | 'partner' }) {
  return (
    <span
      aria-hidden
      className="inline-block size-2.5 shrink-0 rounded-full"
      style={{ background: MEMBER_COLOR[member] }}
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

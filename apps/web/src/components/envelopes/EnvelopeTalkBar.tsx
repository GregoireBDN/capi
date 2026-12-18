import { CheckIcon, PiggyBankIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatWholeEuros } from '#/lib/money'

type TalkPart = {
  key: string
  cents: number
  background: string
  /** Said by readers and on hover; the icon says it on screen. */
  name: string
  icon?: ReactNode
}

/**
 * An envelope over its target as one thick bar that says it (the owner's
 * « A · Barre parlante », #1095, like the budget's): filled in the
 * envelope's colour as far as what is set aside, « 3 500 € » written in the
 * fill, « reste 2 500 € » in the white track. Never narrower than its
 * words; a full envelope is one coloured bar with a tick. An itemised
 * envelope fills twice: ✓ what is paid, then what is set aside, paler.
 */
export function EnvelopeTalkBar({
  heldCents,
  paidCents = 0,
  targetCents,
  color,
}: {
  heldCents: number
  /** What an itemised envelope already paid (#940), before what it holds. */
  paidCents?: number
  targetCents: number
  color: string
}) {
  const parts: TalkPart[] = [
    ...(paidCents > 0
      ? [
          {
            key: 'paid',
            cents: paidCents,
            background: color,
            name: 'Payé',
            icon: <CheckIcon strokeWidth={3} />,
          },
        ]
      : []),
    {
      key: 'held',
      cents: Math.max(heldCents, 0),
      background:
        paidCents > 0 ? `color-mix(in srgb, ${color} 62%, var(--card))` : color,
      name: 'De côté',
      icon: paidCents > 0 ? <PiggyBankIcon /> : undefined,
    },
  ]
  const done = parts.reduce((sum, p) => sum + p.cents, 0)
  const left = Math.max(targetCents - done, 0)
  const scale = Math.max(targetCents, done, 1)
  return (
    <div
      role="meter"
      aria-label="Sur l’objectif"
      aria-valuemin={0}
      aria-valuemax={targetCents}
      aria-valuenow={Math.min(done, targetCents)}
      aria-valuetext={[
        ...parts.map((p) => `${p.name} ${formatWholeEuros(p.cents)}`),
        left > 0 ? `reste ${formatWholeEuros(left)}` : 'objectif atteint',
      ].join(', ')}
      data-slot="envelope-talk-bar"
      className="@container/talk bg-card flex h-11 overflow-hidden rounded-2xl text-sm font-bold whitespace-nowrap tabular-nums shadow-[var(--glass-edge),var(--glass-shadow-md)] [&_svg]:size-4 [&_svg]:shrink-0"
    >
      {parts.map((part, i) => (
        <span
          key={part.key}
          aria-hidden
          title={part.name}
          className="flex min-w-max items-center gap-1 rounded-2xl px-3 text-white transition-[flex-grow] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
          style={{
            flex: `${part.cents / scale} 1 0%`,
            backgroundColor: part.background,
            // The second fill tucks under the first's round end.
            marginLeft: i > 0 ? '-1rem' : undefined,
            paddingLeft: i > 0 ? '1.55rem' : undefined,
            zIndex: parts.length - i,
          }}
        >
          {/* A narrow bar keeps the amounts, drops the icons. */}
          <span className="contents @max-[14rem]/talk:hidden">{part.icon}</span>
          {formatWholeEuros(part.cents)}
          {left === 0 && i === parts.length - 1 && (
            <span className="ml-auto pl-3 font-semibold opacity-85">
              ✓ objectif
            </span>
          )}
        </span>
      ))}
      {left > 0 && (
        <span
          aria-hidden
          className="text-muted-foreground flex min-w-max items-center justify-end px-3 font-semibold"
          style={{ flex: `${left / scale} 1 0%` }}
        >
          {/* Three parts: the amount alone, « reste » for readers. */}
          {parts.length === 1 && 'reste '}
          {formatWholeEuros(left)}
        </span>
      )}
    </div>
  )
}

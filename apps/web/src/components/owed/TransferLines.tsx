import { cn, IconDisc } from '@capi/ui'
import { CalendarClockIcon, CheckIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
import { shortDay } from './format'
import type { RecapLine, TransferRecap } from './transfer-recap'

const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${formatCents(Math.abs(cents))}`

/**
 * The recap's lines (#1178, « A · La liste »): what the owner paid (their
 * share, green), what they paid (his share, orange), then their charges to
 * come, each with a round tick; an unticked one fades and is struck.
 */
export function TransferLines({
  recap,
  name,
  ticks,
  onToggle,
}: {
  recap: TransferRecap
  name: string
  ticks: ReadonlySet<string>
  onToggle: (key: string) => void
}) {
  return (
    <div className="space-y-1">
      {recap.theirs.length > 0 && (
        <Section title={`${name} vous doit`} totalCents={recap.theirsCents}>
          {recap.theirs.map((line) => (
            <Line key={line.key} line={line} sign={1} />
          ))}
        </Section>
      )}
      {recap.mine.length > 0 && (
        <Section title="Vous lui devez" totalCents={-recap.mineCents}>
          {recap.mine.map((line) => (
            <Line key={line.key} line={line} sign={-1} />
          ))}
        </Section>
      )}
      {recap.coming.length > 0 && (
        <Section
          title="À venir"
          icon={<CalendarClockIcon aria-hidden className="size-3.5" />}
          totalCents={recap.tickedCents}
        >
          <ul aria-label="Régler d’avance">
            {recap.coming.map((line) => {
              const on = ticks.has(line.key)
              return (
                <li key={line.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => onToggle(line.key)}
                    className="flex min-h-11 w-full items-center gap-3 text-left"
                  >
                    <LineBody line={line} sign={1} dim={!on} />
                    <span
                      aria-hidden
                      className={cn(
                        'grid size-6 shrink-0 place-items-center rounded-full',
                        on ? 'bg-primary text-primary-foreground' : 'glass-bar',
                      )}
                    >
                      {on && <CheckIcon className="size-3.5" />}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Section>
      )}
    </div>
  )
}

function Section({
  title,
  icon,
  totalCents,
  children,
}: {
  title: string
  icon?: ReactNode
  totalCents: number
  children: ReactNode
}) {
  return (
    <section aria-label={title}>
      <h3 className="text-muted-foreground flex items-center gap-1.5 pt-3 text-xs font-semibold">
        {icon}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        <span className="tabular-nums">{signed(totalCents)}</span>
      </h3>
      {children}
    </section>
  )
}

function Line({ line, sign }: { line: RecapLine; sign: 1 | -1 }) {
  return (
    <div className="flex min-h-11 items-center gap-3">
      <LineBody line={line} sign={sign} />
    </div>
  )
}

function LineBody({
  line,
  sign,
  dim = false,
}: {
  line: RecapLine
  sign: 1 | -1
  dim?: boolean
}) {
  return (
    <>
      <IconDisc
        color={line.color}
        monogram={line.name}
        size="sm"
        tone="tint"
        className={cn(dim && 'opacity-45')}
      />
      <span
        className={cn('min-w-0 flex-1 leading-tight', dim && 'opacity-45')}
      >
        <span className="block truncate text-sm font-medium">
          {line.name}
        </span>
        <span className="text-muted-foreground block text-xs">
          {shortDay(line.date)}
        </span>
      </span>
      <span
        className={cn(
          'text-sm font-semibold whitespace-nowrap tabular-nums',
          dim
            ? 'text-muted-foreground line-through opacity-60'
            : sign > 0
              ? OWED_TONE
              : OWE_TONE,
        )}
      >
        {signed(sign * line.cents)}
      </span>
    </>
  )
}

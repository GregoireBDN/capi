import { cn } from '@capi/ui'
import { USAGE_BLOCKS, USAGE_CAUSES } from '@capi/shared/usage'
import { daysBetween } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { CheckIcon } from 'lucide-react'
import type { AdminUserDto } from '#/api/types.gen'
import { STUCK_INK } from '../charts/paint'
import { TesterDays } from '../charts/TesterDays'
import { agoLabel } from './persons'

/** Under the name, only what the panel does not show; else nothing. */
export function aboutTester(
  t: Tester,
  today: string,
  state?: AdminUserDto['state'],
): string {
  if (state === 'suspended') return 'Suspendu'
  if (t.step === 0)
    return `Invitation envoyée ${agoLabel(daysBetween(t.invitedOn, today))}`
  return t.refused ? 'Refuse d’être compté' : ''
}

const STEPS = ['Compte', 'Chiffres', 'Retour', 'Fidèle'] as const
/** The steps the counters tell: unknown for who refused them. */
const FIRST_COUNTED_STEP = 2

/** A tester's days, their steps and where they stopped (#1683). */
export function TesterDetail({
  tester: t,
  today,
}: {
  tester: Tester
  today: string
}) {
  const steps = t.refused ? STEPS.slice(0, FIRST_COUNTED_STEP) : STEPS
  const stop =
    t.stop && `${USAGE_BLOCKS[t.stop.block]} : ${USAGE_CAUSES[t.stop.cause]}`
  return (
    <>
      {!t.refused && <TesterDays tester={t} today={today} />}
      <div className="bg-card rounded-card space-y-2.5 p-3">
        <ol aria-label="Étapes" className="flex">
          {steps.map((name, index) => (
            <StepMark
              key={name}
              name={name}
              done={t.step > index}
              stopped={t.step === index && stop !== null}
            />
          ))}
        </ol>
        {stop && (
          <p className={cn('text-center text-sm font-medium', STUCK_INK)}>
            {stop}
          </p>
        )}
      </div>
    </>
  )
}

function StepMark({
  name,
  done,
  stopped,
}: {
  name: string
  done: boolean
  stopped: boolean
}) {
  const open = !done && !stopped
  return (
    <li className="group relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-xs max-[370px]:text-[13px]">
      <span
        aria-hidden
        className={cn(
          'absolute top-[calc(0.75rem-1.5px)] right-[calc(50%+0.95rem)] left-[calc(-50%+0.95rem)] h-[3px] rounded-full group-first:hidden',
          done ? 'bg-done' : 'bg-foreground/12',
        )}
      />
      <span
        role="img"
        aria-label={done ? 'Fait' : stopped ? 'Bloqué' : 'Pas encore'}
        className={cn(
          'grid size-6 place-items-center rounded-full font-bold [&_svg]:size-3.5 [&_svg]:stroke-3',
          done && 'bg-done text-done-foreground',
          stopped && 'bg-chart-2 text-white',
          open && 'bg-foreground/12',
        )}
      >
        {done ? <CheckIcon aria-hidden /> : stopped ? '!' : ''}
      </span>
      <span
        className={cn(
          'max-w-full truncate',
          open ? 'text-muted-foreground' : 'font-medium',
        )}
      >
        {name}
      </span>
    </li>
  )
}

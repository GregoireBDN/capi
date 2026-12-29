import { Button, cn } from '@capi/ui'
import { USAGE_BLOCKS, USAGE_CAUSES } from '@capi/shared/usage'
import type { UsagePlatform } from '@capi/shared/usage'
import { daysBetween } from '@capi/shared/usage-reading'
import type { Tester } from '@capi/shared/usage-reading'
import { CheckIcon, MailIcon } from 'lucide-react'
import type { AdminUserDto } from '#/api/types.gen'
import { STUCK_INK } from '../charts/paint'
import { TesterDays } from '../charts/TesterDays'
import { agoLabel } from './persons'

const PLATFORMS: Record<UsagePlatform, string> = {
  app: 'Dans l’app',
  web_phone: 'Site, téléphone',
  web_computer: 'Site, ordinateur',
}

/** « Dans l’app, hier », under the name. */
export function aboutTester(
  t: Tester,
  today: string,
  state?: AdminUserDto['state'],
): string {
  if (state === 'suspended') return 'Suspendu'
  if (t.step === 0)
    return `Invitation envoyée ${agoLabel(daysBetween(t.invitedOn, today))}`
  if (t.refused) return 'Refuse d’être compté'
  if (!t.lastDay || !t.platform) return 'Pas encore venu depuis l’inscription'
  return `${PLATFORMS[t.platform]}, ${agoLabel(daysBetween(t.lastDay, today))}`
}

const STEPS = ['Compte', 'Chiffres', 'Retour', 'Fidèle'] as const
/** The steps the counters tell: unknown for who refused them. */
const FIRST_COUNTED_STEP = 2

/** A tester's days, their steps and where they stopped (#1683). */
export function TesterDetail({
  tester: t,
  today,
  email,
}: {
  tester: Tester
  today: string
  email: string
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
      <Button asChild size="lg" fullWidth variant="secondary">
        <a href={`mailto:${email}`}>
          <MailIcon />
          Écrire à {t.name}
        </a>
      </Button>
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

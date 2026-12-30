import { cn, IconDisc, Switch } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CarIcon,
  CheckIcon,
  ChevronRightIcon,
  GaugeIcon,
  MapPinIcon,
  MinusIcon,
  PercentIcon,
  PlusIcon,
  RouteIcon,
} from 'lucide-react'
import { Fragment, useId, useState } from 'react'
import { BPS_STEP, MODE_ORDER, MODE_WORDS, modeTile } from '@capi/shared/fuel'
import type { FuelShareDto, FuelShareMode } from '#/api/types.gen'
import {
  afterFuelChanged,
  ContactAvatar,
  owedErrorMessage,
  updateFuelShare,
} from '#/components/owed'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { ROW_BUTTON } from '#/lib/row-list'
import { toast } from '#/lib/toast'

const ICONS = {
  percent: PercentIcon,
  own_car: CarIcon,
  per_km: RouteIcon,
} as const

/** A line of a card: as tall as a finger, its text in line with the others. */
const ROW = 'flex min-h-[56px] items-center gap-3 px-2'

/**
 * « Comment partager ? » (the owner's « Une question, puis les voitures », #1818,
 * 2026-12-30): the three ways as lines, a round tick on the chosen one,
 * nothing else in that card (his « un radio mélangé aux trajets, c’est
 * chelou », same day). What the chosen way needs is a card of its own
 * under it, each line behind its solid tile: the contact's part between −
 * and +, or the habitual trips (their own page) and « Vérifier au
 * compteur ».
 * Saved where it is tapped; only the months not shared out yet follow.
 */
export function ShareMode({ share }: { share: FuelShareDto }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState(share.mode)
  const [bps, setBps] = useState(share.contactBps ?? 5_000)
  const save = useMutation({
    mutationFn: (body: { mode: FuelShareMode; contactBps?: number }) =>
      updateFuelShare(share.id, body),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setMode(share.mode)
      setBps(share.contactBps ?? 5_000)
      toast.error(owedErrorMessage(error))
    },
  })
  const chosen = modeTile(mode)
  const part = (next: number) => {
    setMode('percent')
    setBps(next)
    save.mutate({ mode: 'percent', contactBps: next })
  }
  return (
    <section aria-labelledby={id}>
      <SectionTitle id={id} title="Comment partager ?" wrap />
      <div className="card-surface rounded-card space-y-0.5 p-1">
        {MODE_ORDER.map((value) => {
          const on = value === chosen
          const Icon = ICONS[value]
          return (
            <Fragment key={value}>
              <button
                type="button"
                aria-pressed={on}
                className={cn(
                  ROW_BUTTON,
                  ROW,
                  on && 'bg-month-band hover:bg-month-band text-primary',
                )}
                onClick={() => {
                  if (on) return
                  setMode(value)
                  save.mutate(
                    value === 'percent'
                      ? { mode: value, contactBps: bps }
                      : { mode: value },
                  )
                }}
              >
                <IconDisc
                  shape="tile"
                  size="md"
                  color={on ? 'var(--chart-3)' : 'var(--chart-target)'}
                >
                  <Icon strokeWidth={2.4} />
                </IconDisc>
                <span className="min-w-0 flex-1 leading-tight font-medium">
                  {MODE_WORDS[value]}
                </span>
                <Tick on={on} />
              </button>
            </Fragment>
          )
        })}
      </div>
      {chosen !== 'own_car' && (
        <div className="card-surface rounded-card mt-3 space-y-0.5 p-1">
          {chosen === 'percent' ? (
            <PartRow name={share.contactName} bps={bps} onChange={part} />
          ) : (
            <KmRows share={share} />
          )}
        </div>
      )}
    </section>
  )
}

/** The round tick at the end of a line one picks. */
function Tick({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        'mr-1 grid size-[22px] shrink-0 place-items-center rounded-full',
        on
          ? 'bg-primary text-primary-foreground'
          : 'ring-muted-foreground/35 ring-2 ring-inset',
      )}
    >
      {on && <CheckIcon strokeWidth={3} className="size-[13px]" />}
    </span>
  )
}

const KEY =
  'bg-month-band text-primary hover:bg-primary/15 focus-visible:ring-ring/50 touch-hitbox relative grid size-[34px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-[3px] disabled:opacity-40 [&_svg]:size-[16px]'

/** The contact's part, 5 % at a time between − and +. */
function PartRow({
  name,
  bps,
  onChange,
}: {
  name: string
  bps: number
  onChange: (bps: number) => void
}) {
  return (
    <div
      role="group"
      aria-label={`Part de ${name}`}
      className={cn(ROW, 'gap-2')}
    >
      <ContactAvatar name={name} className="size-[32px] text-[12px]" />
      <span className="ml-1 min-w-0 flex-1 truncate font-medium">{name}</span>
      <button
        type="button"
        aria-label="Cinq pour cent de moins"
        className={KEY}
        disabled={bps <= 0}
        onClick={() => onChange(Math.max(0, bps - BPS_STEP))}
      >
        <MinusIcon aria-hidden strokeWidth={2.6} />
      </button>
      <span className="min-w-[2.9rem] text-center text-lg font-semibold whitespace-nowrap tabular-nums">
        {bps / 100} %
      </span>
      <button
        type="button"
        aria-label="Cinq pour cent de plus"
        className={KEY}
        disabled={bps >= 10_000}
        onClick={() => onChange(Math.min(10_000, bps + BPS_STEP))}
      >
        <PlusIcon aria-hidden strokeWidth={2.6} />
      </button>
    </div>
  )
}

/**
 * « Au km »: the habitual trips, counted, on their own page; and « Vérifier
 * au compteur » (#965): the km the odometers show but nobody declared are
 * split half and half. Saved at once.
 */
function KmRows({ share }: { share: FuelShareDto }) {
  const id = useId()
  const queryClient = useQueryClient()
  const [on, setOn] = useState(share.odometerCheck)
  const save = useMutation({
    mutationFn: (value: boolean) =>
      updateFuelShare(share.id, { odometerCheck: value }),
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => {
      setOn(share.odometerCheck)
      toast.error(owedErrorMessage(error))
    },
  })
  return (
    <>
      <Link to={ROUTES.settingsCarsTrips} className={cn(ROW_BUTTON, ROW)}>
        <IconDisc shape="tile" size="md" color="var(--chart-3)">
          <MapPinIcon strokeWidth={2.4} />
        </IconDisc>
        <span className="min-w-0 flex-1 leading-tight font-medium">
          Trajets habituels
        </span>
        <span className="text-muted-foreground tabular-nums">
          {share.habits.length}
        </span>
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0"
        />
      </Link>
      <div className={ROW}>
        <IconDisc shape="tile" size="md" color="var(--chart-7)">
          <GaugeIcon strokeWidth={2.4} />
        </IconDisc>
        <label
          htmlFor={id}
          className="min-w-0 flex-1 leading-tight font-medium"
        >
          Vérifier au compteur
        </label>
        <Switch
          id={id}
          checked={on}
          onCheckedChange={(next) => {
            setOn(next)
            save.mutate(next)
          }}
        />
      </div>
    </>
  )
}

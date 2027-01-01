import { DEMO_COUNTS } from '@capi/shared/guided-demo'
import type { DemoTarget } from '@capi/shared/guided-demo'
import {
  DEMO_CURVE,
  DEMO_CURVE_AREA,
  DEMO_CURVE_PATH,
  DEMO_DEBT_CENTS,
  DEMO_ENVELOPE,
  DEMO_FRIENDS,
  DEMO_WORTH,
  DEMO_WORTH_PARTS,
} from '@capi/shared/guided-demo-figures'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import { FAMILY_COLORS } from '@capi/shared/palette'
import { IconDisc } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  ChevronRightIcon,
  FileUpIcon,
  FlagIcon,
  LandmarkIcon,
  LayoutGridIcon,
  NotebookPenIcon,
  PiggyBankIcon,
  PlaneIcon,
  UsersIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import {
  Card,
  Count,
  Figure,
  Label,
  Line,
  PageTop,
  Spot,
  TripDisc,
  inColor,
} from './parts'
import { useStage } from './use-stage'

interface MenuRow {
  label: string
  icon: LucideIcon
  color: string
  spot?: DemoTarget
}

const MENU: readonly MenuRow[] = [
  { label: 'Bilans', icon: NotebookPenIcon, color: FAMILY_COLORS.bank },
  {
    label: 'Patrimoine',
    icon: LandmarkIcon,
    color: FAMILY_COLORS.home,
    spot: 'nav-worth',
  },
  {
    label: 'Remboursements',
    icon: UsersIcon,
    color: FAMILY_COLORS.eating,
    spot: 'nav-owed',
  },
  { label: 'Réserves', icon: PiggyBankIcon, color: FAMILY_COLORS.leisure },
  { label: 'Relevés', icon: FileUpIcon, color: FAMILY_COLORS.moving },
]

/** « Menu », on a phone: the pages its tab bar has no room for. */
export function Menu() {
  return (
    <>
      <PageTop icon={LayoutGridIcon} title="Menu" />
      {MENU.map(({ label, icon: Icon, color, spot }) => {
        const row = (
          <Line
            disc={
              <IconDisc color={color} tone="tint" size="lg">
                <Icon />
              </IconDisc>
            }
            label={label}
            end={<ChevronRightIcon className="text-muted-foreground" />}
          />
        )
        const look = 'mb-[9px] py-0'
        return spot ? (
          <Spot key={label} name={spot}>
            <Card className={look}>{row}</Card>
          </Spot>
        ) : (
          <Card key={label} className={look}>
            {row}
          </Card>
        )
      })}
    </>
  )
}

/** « Remboursements »: who owes what, the first amount counted up. */
export function Owed() {
  const { scene } = useStage()
  const [friend, other] = DEMO_FRIENDS
  const person = (name: string, note: string, end: ReactNode) => (
    <Card className="mb-[10px]">
      <Line
        disc={
          <IconDisc color="var(--primary)" size="lg">
            {initials(name)}
          </IconDisc>
        }
        label={name}
        note={note}
        end={<b className="text-[22px] font-semibold tabular-nums">{end}</b>}
      />
    </Card>
  )
  return (
    <>
      <PageTop icon={UsersIcon} title="Remboursements" />
      {person(
        friend,
        'te doit',
        <span className="text-chart-delta-good">
          <Count
            value={scene.owedCents}
            ms={DEMO_COUNTS.owed}
            format={(cents) => `+${formatWholeEuros(cents)}`}
          />
        </span>,
      )}
      {person(other, 'tu lui dois', formatWholeEuros(-DEMO_DEBT_CENTS))}
    </>
  )
}

/**
 * « Réserves »: the envelope the assistant made, with each expense of the
 * trip, flies to its day.
 */
export function Envelopes() {
  const { scene } = useStage()
  const { label, color, targetCents, monthCents, months, lines } = DEMO_ENVELOPE
  const aside = scene.months * monthCents
  const share = aside / targetCents
  const month = scene.months > 0 ? months[scene.months - 1] : 'Décembre'
  return (
    <>
      <PageTop icon={PiggyBankIcon} title="Réserves" />
      {!scene.made && <Label>Rien de côté pour l’instant</Label>}
      {scene.made && (
        <Card className="demo-pops px-[18px] py-[16px]">
          <div style={inColor(color)}>
            <p className="mb-[12px] flex justify-between text-[20px] font-semibold">
              {label}
              <span className="text-chart-delta-good">
                +{formatWholeEuros(monthCents)} par mois
              </span>
            </p>
            <div className="relative h-[52px] overflow-hidden rounded-[16px] bg-[color-mix(in_srgb,var(--c)_16%,var(--card))]">
              <FlagIcon className="absolute top-[14px] right-[16px] size-[24px] text-(--c)" />
              <div
                className="absolute inset-y-0 left-0 min-w-[52px] rounded-[26px] bg-[color-mix(in_srgb,var(--c)_45%,var(--card))] transition-[width] duration-300 ease-out motion-reduce:transition-none"
                style={{ width: `${share * 100}%` }}
              >
                <span className="absolute top-0 right-0 grid size-[52px] place-items-center rounded-full bg-(--c) text-white">
                  <PlaneIcon className="size-[24px]" />
                </span>
              </div>
            </div>
            <p className="text-muted-foreground mt-[10px] flex justify-between text-[16.5px]">
              <span>
                <Count value={aside} ms={240} format={formatWholeEuros} /> sur{' '}
                {formatWholeEuros(targetCents)}
              </span>
              <span>{month}</span>
            </p>
          </div>
        </Card>
      )}
      {scene.made && (
        <div className="mt-[10px] grid gap-[8px] group-data-tight/demo:mt-[8px] group-data-tight/demo:gap-[6px]">
          {lines.map(({ label: line, icon, cents }, at) => (
            <div
              key={line}
              className="demo-pops card-surface flex min-h-[52px] items-center gap-[12px] rounded-[18px] px-[16px] text-[18px] group-data-tight/demo:min-h-[42px]"
              style={{ animationDelay: `${(at + 1) * 90}ms` }}
            >
              <TripDisc icon={icon} />
              <span className="flex-1 font-medium">{line}</span>
              <span className="font-semibold tabular-nums">
                {formatWholeEuros(cents)}
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

const PART_COLORS = {
  chart1: 'var(--chart-1)',
  chart7: 'var(--chart-7)',
  primaryDeep: 'color-mix(in oklab, var(--primary) 60%, black)',
} as const

/** « Patrimoine »: all there is, and the year behind it under the finger. */
export function Worth() {
  const { scene, device } = useStage()
  const at = DEMO_WORTH[scene.month]
  const spotAt = ({ x, y }: { x: number; y: number }) => ({
    left: `${x * 100}%`,
    top: `${y * 100}%`,
  })
  return (
    <>
      <PageTop icon={LandmarkIcon} title="Patrimoine" />
      <Label>{at.month}</Label>
      <Figure>{formatWholeEuros(at.cents)}</Figure>
      <div className="my-[14px] grid h-[88px] grid-cols-[1.35fr_1fr_0.8fr] gap-[4px] group-data-tight/demo:my-[12px] group-data-tight/demo:h-[64px] [@container(height<500px)]:hidden">
        {DEMO_WORTH_PARTS.map(({ label, cents, tone }) => (
          <div
            key={label}
            className="rounded-[13px] bg-(--c) px-[12px] py-[9px] text-[15px] leading-[1.2] font-semibold text-white"
            style={inColor(PART_COLORS[tone])}
          >
            {label}
            <b className="block text-[17px] font-semibold">
              {formatWholeEuros(cents)}
            </b>
          </div>
        ))}
      </div>
      <Card className="px-[20px] py-[18px]">
        <div
          className={cn(
            'relative h-[150px] group-data-tight/demo:h-[96px]',
            device === 'computer' && 'h-[180px]',
          )}
        >
          <svg
            viewBox={`0 0 ${DEMO_CURVE.width} ${DEMO_CURVE.height}`}
            preserveAspectRatio="none"
            className="size-full overflow-visible"
          >
            <path d={DEMO_CURVE_AREA} className="fill-primary/12" />
            <path
              d={DEMO_CURVE_PATH}
              fill="none"
              className="stroke-primary"
              strokeWidth={3}
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {DEMO_WORTH.map((point, month) => (
            <span
              key={month}
              data-demo={`month-${month}`}
              className="absolute"
              style={spotAt(point)}
            />
          ))}
          <span
            className="bg-primary border-card absolute -mt-[9px] -ml-[9px] size-[18px] rounded-full border-[3px] shadow-md transition-[left,top] duration-100 ease-linear motion-reduce:transition-none"
            style={spotAt(at)}
          />
        </div>
      </Card>
    </>
  )
}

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
import { menuBlocks, menuLook } from '@capi/shared/menu-list'
import type { MenuPath } from '@capi/shared/menu-list'
import { initials } from '@capi/shared/initials'
import { formatWholeEuros } from '@capi/shared/money'
import { IconDisc, NavTile } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  ChevronRightIcon,
  FlagIcon,
  LandmarkIcon,
  LayoutGridIcon,
  PiggyBankIcon,
  PlaneIcon,
  UsersIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Glyph } from '#/components/shared'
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

const MENU: readonly { path: MenuPath; label: string; spot?: DemoTarget }[] = [
  { path: '/month-review', label: 'Bilans' },
  { path: '/accounts', label: 'Patrimoine', spot: 'nav-worth' },
  // Before Réserves: the pointer taps it, clear of the bar on a short phone.
  { path: '/owed', label: 'Remboursements', spot: 'nav-owed' },
  { path: '/reserves', label: 'Réserves' },
  { path: '/import', label: 'Relevés' },
]

/** « Menu », on a phone: the pages its tab bar has no room for, in blocks. */
export function Menu() {
  return (
    <>
      <PageTop icon={LayoutGridIcon} title="Menu" />
      {menuBlocks(MENU, ({ path }) => path).map(({ label: block, ...rest }) => (
        <Card key={block} className="mb-[13px]">
          {rest.items.map(({ path, label, spot }) => {
            const row = (
              <Line
                disc={
                  <NavTile tone={rest.tone}>
                    <Glyph name={menuLook(path).glyph} />
                  </NavTile>
                }
                label={label}
                end={<ChevronRightIcon className="text-muted-foreground" />}
              />
            )
            return spot ? (
              <Spot key={path} name={spot}>
                {row}
              </Spot>
            ) : (
              <div key={path}>{row}</div>
            )
          })}
        </Card>
      ))}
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
 * trip. It starts empty, then each month puts its part in it and the plane
 * goes on to its flag.
 */
export function Envelopes() {
  const { scene } = useStage()
  const { label, targetCents, monthCents, months, lines } = DEMO_ENVELOPE
  const aside = scene.months * monthCents
  return (
    <>
      <PageTop icon={PiggyBankIcon} title="Réserves" />
      {!scene.made && <Label>Rien de côté pour l’instant</Label>}
      {scene.made && (
        <Card className="demo-pops px-[18px] py-[16px] group-data-tight/demo:py-[12px]">
          <div style={inColor('var(--primary)')}>
            <p className="mb-[12px] flex items-baseline justify-between text-[20px] font-semibold">
              {label}
              <span className="text-muted-foreground text-[16.5px] font-normal tabular-nums">
                <b className="text-foreground text-[20px] font-semibold">
                  <Count value={aside} ms={360} format={formatWholeEuros} />
                </b>{' '}
                sur {formatWholeEuros(targetCents)}
              </span>
            </p>
            <div className="relative h-[52px] overflow-hidden rounded-[26px] bg-[color-mix(in_srgb,var(--c)_16%,var(--card))]">
              <FlagIcon className="absolute top-[14px] right-[16px] size-[24px] text-(--c)" />
              <div
                className="absolute inset-y-0 left-0 min-w-[52px] rounded-[26px] bg-[color-mix(in_srgb,var(--c)_45%,var(--card))] transition-[width] duration-400 ease-out motion-reduce:transition-none"
                style={{ width: `${(aside / targetCents) * 100}%` }}
              >
                <span className="absolute top-0 right-0 grid size-[52px] place-items-center rounded-full bg-(--c) text-white">
                  <PlaneIcon className="size-[24px]" />
                </span>
              </div>
            </div>
            <div className="mt-[8px] grid grid-cols-6 text-center text-[14px] leading-[1.3]">
              {months.map((month, at) => (
                <p
                  key={month}
                  className={cn(
                    'text-muted-foreground w-[52px] justify-self-end transition-opacity duration-300 motion-reduce:transition-none',
                    at >= scene.months && 'opacity-60',
                  )}
                >
                  {month}
                  {at < scene.months && (
                    <b className="demo-pops text-chart-delta-good block font-semibold whitespace-nowrap">
                      +{formatWholeEuros(monthCents)}
                    </b>
                  )}
                  {at >= scene.months && <span className="block">&nbsp;</span>}
                </p>
              ))}
            </div>
          </div>
        </Card>
      )}
      {scene.made && (
        <Card className="demo-pops mt-[10px] px-[16px] py-[6px] [animation-delay:120ms]">
          {lines.map(({ label: line, icon, cents }) => (
            <p
              key={line}
              className="flex min-h-[44px] items-center gap-[12px] text-[18px] group-data-tight/demo:min-h-[35px]"
            >
              <TripDisc icon={icon} />
              <span className="flex-1">{line}</span>
              <b className="font-semibold tabular-nums">
                {formatWholeEuros(cents)}
              </b>
            </p>
          ))}
        </Card>
      )}
    </>
  )
}

const PART_COLORS = {
  chart1: 'var(--chart-1)',
  chart7: 'var(--chart-7)',
  primaryDeep: 'color-mix(in oklab, var(--primary) 60%, black)',
} as const

/**
 * « Patrimoine »: all there is and what it is made of, in the month the
 * finger is over on the curve.
 */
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
      <div className="my-[14px] flex h-[88px] gap-[4px] group-data-tight/demo:my-[12px] group-data-tight/demo:h-[64px] [@container(height<500px)]:hidden">
        {DEMO_WORTH_PARTS.map(({ label, tone }, part) => (
          <div
            key={label}
            className="min-w-[88px] basis-0 rounded-[13px] bg-(--c) px-[12px] py-[9px] text-[15px] leading-[1.2] font-semibold text-white"
            style={{
              ...inColor(PART_COLORS[tone]),
              flexGrow: at.partsCents[part],
            }}
          >
            {label}
            <b className="block text-[17px] font-semibold whitespace-nowrap tabular-nums">
              {formatWholeEuros(at.partsCents[part])}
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

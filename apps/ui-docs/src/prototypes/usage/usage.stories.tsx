import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  ActivityIcon,
  ArrowDownIcon,
  CalendarCheckIcon,
  CalendarDaysIcon,
  ChevronLeftIcon,
  FileUpIcon,
  HouseIcon,
  UserPlusIcon,
} from 'lucide-react'
import {
  AnswerFigure,
  IconDisc,
  ItemRow,
  Meter,
  RingFigure,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { ReactNode } from 'react'

/**
 * Prototype (#351), to choose only: the admin's « Usage » page of #1523,
 * how far invited people get in their first steps and who comes back.
 * Synthetic counts, no person named.
 */
const meta = {
  title: 'Prototypes/Usage',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const TOTAL = 8

const FIRST_STEPS = [
  { icon: <UserPlusIcon />, label: 'Compte créé', count: 8 },
  { icon: <FileUpIcon />, label: 'Premières données', count: 6 },
  { icon: <HouseIcon />, label: 'Tableau de bord', count: 5 },
]

const RETURNS = [
  { icon: <CalendarCheckIcon />, label: 'Revenu à 7 jours', count: 4 },
  { icon: <CalendarDaysIcon />, label: 'Revenu à 30 jours', count: 3 },
]

/** Openings per day over two weeks, for the counters-only version. */
const OPENINGS = [2, 3, 1, 0, 4, 3, 2, 2, 5, 3, 1, 2, 4, 3]

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background min-h-dvh px-4 py-5 md:px-8 md:py-7">
      <div className="space-y-5">
        <header className="flex items-center gap-3">
          <span className="card-surface grid size-11 shrink-0 place-items-center rounded-full">
            <ChevronLeftIcon className="size-5" />
          </span>
          <IconDisc color="var(--chart-5)" tone="tint" size="lg" shape="tile">
            <ActivityIcon />
          </IconDisc>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
            Usage
          </h1>
        </header>
        <SegmentedControl
          aria-label="Période"
          value="3m"
          onValueChange={() => {}}
        >
          <SegmentedControlItem value="30d">30 jours</SegmentedControlItem>
          <SegmentedControlItem value="3m">3 mois</SegmentedControlItem>
          <SegmentedControlItem value="13m">13 mois</SegmentedControlItem>
        </SegmentedControl>
        {children}
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-muted-foreground px-1 text-sm font-semibold">
      {children}
    </h2>
  )
}

function Reached() {
  return (
    <AnswerFigure
      label="Arrivés au tableau de bord"
      value={<>5 sur {TOTAL}</>}
      size="page"
    />
  )
}

function BarRow({
  icon,
  label,
  count,
}: {
  icon: ReactNode
  label: string
  count: number
}) {
  return (
    <li className="card-surface relative isolate flex min-h-14 items-center gap-3 rounded-2xl px-3 py-2">
      <Meter
        variant="backdrop"
        value={count}
        max={TOTAL}
        color="var(--primary)"
        label={`${label}, ${count} sur ${TOTAL}`}
      />
      <span className="relative grid size-8 place-items-center [&_svg]:size-5">
        {icon}
      </span>
      <span className="relative flex-1 font-semibold">{label}</span>
      <span className="relative text-lg font-bold tabular-nums">{count}</span>
    </li>
  )
}

/** A · bars: each step a row filled as far as people got, returns as rings. */
export const Barres: Story = {
  render: () => (
    <Page>
      <Reached />
      <ul className="space-y-2">
        {FIRST_STEPS.map((step) => (
          <BarRow key={step.label} {...step} />
        ))}
      </ul>
      <SectionTitle>Reviennent</SectionTitle>
      <div className="card-surface rounded-card flex justify-around p-4">
        {[
          { after: '7 jours', count: 4 },
          { after: '30 jours', count: 3 },
        ].map((back) => (
          <div key={back.after} className="flex flex-col items-center gap-2">
            <RingFigure
              value={back.count / 5}
              label={`${back.count} sur 5`}
              name={`Revenus après ${back.after}`}
            />
            <span className="text-sm font-medium">{back.after}</span>
          </div>
        ))}
      </div>
    </Page>
  ),
}

function Dots({ count }: { count: number }) {
  return (
    <span className="flex flex-wrap gap-1.5" aria-hidden>
      {Array.from({ length: TOTAL }, (_, index) => (
        <span
          key={index}
          className={cn(
            'size-3.5 rounded-full',
            index < count ? 'bg-primary' : 'bg-muted',
          )}
        />
      ))}
    </span>
  )
}

function DotRows({ steps }: { steps: typeof FIRST_STEPS }) {
  return (
    <ul className="card-surface rounded-card space-y-1 p-1">
      {steps.map((step) => (
        <li key={step.label}>
          <ItemRow
            className="rounded-control px-2.5"
            leading={
              <IconDisc color="var(--primary)" tone="tint" size="lg">
                {step.icon}
              </IconDisc>
            }
            title={step.label}
            amount={<span className="text-lg font-bold">{step.count}</span>}
            meter={<Dots count={step.count} />}
          />
        </li>
      ))}
    </ul>
  )
}

/** B · dots: one dot per person, filled when the step was reached. */
export const Points: Story = {
  render: () => (
    <Page>
      <Reached />
      <DotRows steps={FIRST_STEPS} />
      <SectionTitle>Reviennent</SectionTitle>
      <DotRows steps={RETURNS} />
    </Page>
  ),
}

const FUNNEL = [...FIRST_STEPS, ...RETURNS]

/** C · funnel: one narrowing shape, the people lost written between steps. */
export const Entonnoir: Story = {
  render: () => (
    <Page>
      <AnswerFigure
        label="Ça décroche à « Premières données »"
        value={<>−2</>}
        size="page"
      />
      <ol className="card-surface rounded-card flex flex-col items-center gap-1 p-4">
        {FUNNEL.map((step, index) => {
          const lost = index > 0 ? FUNNEL[index - 1].count - step.count : 0
          return (
            <li key={step.label} className="flex w-full flex-col items-center">
              {index > 0 && (
                <span className="text-muted-foreground flex items-center gap-1 py-1 text-xs font-semibold tabular-nums">
                  <ArrowDownIcon className="size-3.5" />
                  {lost > 0 ? `−${lost}` : '0'}
                </span>
              )}
              <span className="mb-1 text-sm font-medium">{step.label}</span>
              <span
                className="bg-primary text-primary-foreground grid h-10 min-w-12 place-items-center rounded-full text-lg font-bold tabular-nums"
                style={{
                  width: `${(step.count / TOTAL) * 100}%`,
                  opacity: 1 - index * 0.13,
                }}
              >
                {step.count}
              </span>
            </li>
          )
        })}
      </ol>
    </Page>
  ),
}

/**
 * The same page with anonymous counters only: each step is a count of
 * events, nothing links two days, so no « reviennent ».
 */
export const CompteursSeuls: Story = {
  render: () => (
    <Page>
      <AnswerFigure
        label="Ouvertures cette semaine"
        value={<>19</>}
        size="page"
      />
      <ul className="space-y-2">
        {FIRST_STEPS.map((step) => (
          <BarRow key={step.label} {...step} />
        ))}
      </ul>
      <SectionTitle>Ouvertures par jour</SectionTitle>
      <div className="card-surface rounded-card flex h-32 items-end justify-between gap-1.5 p-4">
        {OPENINGS.map((count, index) => (
          <span
            key={index}
            className="bg-primary/80 min-h-1 max-w-6 flex-1 rounded-md"
            style={{ height: `${(count / 5) * 100}%` }}
          />
        ))}
      </div>
    </Page>
  ),
}

import type { Meta, StoryObj } from '@storybook/react-vite'
import { AnswerFigure, CategoryIcon, cn } from '@capi/ui'
import {
  ChevronRightIcon,
  Clock3Icon,
  TargetIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react'
import * as React from 'react'

/**
 * #562 prototypes: a budget shared by two users. Three directions for the
 * owner to choose from; deleted by the pull request that builds his choice
 * (#351). Synthetic figures only.
 */

const ME = 'var(--chart-1)'
const OTHER = 'var(--chart-7)'

interface Line {
  name: string
  icon: string
  color: string
  target: number
  me: number
  other: number
}

const LINES: Line[] = [
  {
    name: 'Sorties',
    icon: 'beer',
    color: '#e87ba4',
    target: 20000,
    me: 9500,
    other: 13000,
  },
  {
    name: 'Courses',
    icon: 'shopping-cart',
    color: '#1baf7a',
    target: 60000,
    me: 21000,
    other: 18500,
  },
  {
    name: 'Logement',
    icon: 'house',
    color: '#2a78d6',
    target: 140000,
    me: 70000,
    other: 70000,
  },
  {
    name: 'Maison',
    icon: 'sofa',
    color: '#eda100',
    target: 15000,
    me: 4000,
    other: 0,
  },
]

const euros = (cents: number) =>
  new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(cents / 100)

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background text-foreground relative min-h-[780px] w-[390px] space-y-4 overflow-hidden p-4">
      {children}
    </div>
  )
}

function Title({ children }: { children: React.ReactNode }) {
  return <h1 className="pt-2 text-[1.6rem] font-semibold">{children}</h1>
}

function Monogram({
  who,
  size = 'md',
}: {
  who: 'me' | 'other'
  size?: 'sm' | 'md'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full font-semibold text-white',
        size === 'sm' ? 'size-5 text-[10px]' : 'size-8 text-xs',
      )}
      style={{ background: who === 'me' ? ME : OTHER }}
    >
      {who === 'me' ? 'V' : 'S'}
    </span>
  )
}

/** Two-tone bar: my part then the other's, against the target. */
function DuoBar({
  line,
  thin,
}: {
  line: Pick<Line, 'target' | 'me' | 'other'>
  thin?: boolean
}) {
  const total = line.me + line.other
  const scale = Math.max(line.target, total)
  const over = total > line.target
  return (
    <div
      className={cn(
        'bg-muted relative flex overflow-hidden rounded-full',
        thin ? 'h-1.5' : 'h-2.5',
      )}
    >
      <span style={{ width: `${(line.me / scale) * 100}%`, background: ME }} />
      <span
        style={{ width: `${(line.other / scale) * 100}%`, background: OTHER }}
      />
      {over && (
        <span
          className="absolute inset-y-0 w-0.5 bg-[var(--chart-over)]"
          style={{ left: `${(line.target / scale) * 100}%` }}
        />
      )}
    </div>
  )
}

function Amounts({ line }: { line: Line }) {
  const total = line.me + line.other
  const over = total > line.target
  return (
    <span className="shrink-0 text-sm tabular-nums">
      <b className={cn(over && 'text-chart-delta-bad')}>{euros(total)}</b>
      <span className="text-muted-foreground"> / {euros(line.target)}</span>
    </span>
  )
}

function Legend({ partial }: { partial?: boolean }) {
  const me = LINES.reduce((s, l) => s + l.me, 0)
  const other = LINES.reduce((s, l) => s + l.other, 0)
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full" style={{ background: ME }} />
        Vous <b className="tabular-nums">{euros(me)}</b>
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="size-2.5 rounded-full" style={{ background: OTHER }} />
        Sam <b className="tabular-nums">{euros(other)}</b>
        {partial && (
          <Clock3Icon
            aria-label="Mois de Sam connu jusqu’au 18"
            className="text-muted-foreground size-3.5"
          />
        )}
      </span>
    </div>
  )
}

interface Own {
  name: string
  icon: string
  color: string
  target: number
  spent: number
}

const OWN: Own[] = [
  {
    name: 'Transports',
    icon: 'car',
    color: '#0891b2',
    target: 10000,
    spent: 6200,
  },
  {
    name: 'Abonnements',
    icon: 'repeat',
    color: '#7c3aed',
    target: 5000,
    spent: 4300,
  },
  {
    name: 'Shopping',
    icon: 'shopping-bag',
    color: '#e0711a',
    target: 15000,
    spent: 5500,
  },
]

const sum = <T,>(xs: T[], f: (x: T) => number) =>
  xs.reduce((s, x) => s + f(x), 0)
const SHARED_LEFT = sum(LINES, (l) => l.target - l.me - l.other)
const OWN_LEFT = sum(OWN, (l) => l.target - l.spent)

function Bar({ value, target }: { value: number; target: number }) {
  const color =
    value > target
      ? 'var(--chart-over)'
      : value >= target * 0.8
        ? 'var(--warning)'
        : ME
  return (
    <div className="bg-muted h-2.5 overflow-hidden rounded-full">
      <span
        className="block h-full rounded-full"
        style={{
          width: `${Math.min(100, (value / target) * 100)}%`,
          background: color,
        }}
      />
    </div>
  )
}

function Pair() {
  return (
    <span className="flex -space-x-1.5">
      <Monogram who="me" size="sm" />
      <Monogram who="other" size="sm" />
    </span>
  )
}

/** The page's big figure: all that is left, « dont » the shared part. */
function TotalAnswer() {
  const target = sum(OWN, (l) => l.target) + sum(LINES, (l) => l.target)
  const spent = sum(OWN, (l) => l.spent) + sum(LINES, (l) => l.me + l.other)
  return (
    <AnswerFigure
      icon={<TargetIcon />}
      label="Reste à dépenser"
      value={euros(OWN_LEFT + SHARED_LEFT)}
      tone="good"
    >
      <Bar value={spent} target={target} />
      <button
        type="button"
        className="glass-card inline-flex items-center gap-2 rounded-full py-1.5 pr-2 pl-2.5 text-sm"
      >
        <Pair />
        <span>
          dont <b className="tabular-nums">{euros(SHARED_LEFT)}</b> avec Sam
        </span>
        <ChevronRightIcon className="text-muted-foreground size-4" />
      </button>
    </AnswerFigure>
  )
}

function OwnRow({ line }: { line: Own }) {
  return (
    <li className="glass-card rounded-card flex items-center gap-2.5 p-3">
      <CategoryIcon icon={line.icon} color={line.color} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{line.name}</span>
          <span className="shrink-0 text-sm tabular-nums">
            <b>{euros(line.spent)}</b>
            <span className="text-muted-foreground">
              {' '}
              / {euros(line.target)}
            </span>
          </span>
        </span>
        <Bar value={line.spent} target={line.target} />
      </span>
    </li>
  )
}

function SharedRow({ line, badge }: { line: Line; badge?: boolean }) {
  return (
    <li className="glass-card rounded-card flex items-center gap-2.5 p-3">
      <CategoryIcon icon={line.icon} color={line.color} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
            <span className="truncate">{line.name}</span>
            {badge && <Pair />}
          </span>
          <Amounts line={line} />
        </span>
        <DuoBar line={line} />
      </span>
    </li>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="text-muted-foreground px-1 pt-1 text-sm font-medium">
      {children}
    </h2>
  )
}

/* A · Section « Avec Sam »: my lines, then the shared lines in a section. */
function DirectionA() {
  return (
    <Phone>
      <Title>Budget</Title>
      <TotalAnswer />
      <SectionTitle>Dépenses prévues</SectionTitle>
      <ul className="space-y-2">
        {OWN.map((l) => (
          <OwnRow key={l.name} line={l} />
        ))}
      </ul>
      <button
        type="button"
        className="flex w-full items-center gap-2 px-1 pt-1 text-sm"
      >
        <Pair />
        <span className="flex-1 text-left font-medium">Avec Sam</span>
        <span className="tabular-nums">
          <b>{euros(SHARED_LEFT)}</b>
          <span className="text-muted-foreground"> restants</span>
        </span>
        <ChevronRightIcon className="text-muted-foreground size-4" />
      </button>
      <ul className="space-y-2">
        {LINES.map((l) => (
          <SharedRow key={l.name} line={l} />
        ))}
      </ul>
    </Phone>
  )
}

/* B · Mêlées: one list, the shared lines marked by the pair and two colours. */
function DirectionB() {
  const rows = [
    ...OWN.map((l) => ({
      name: l.name,
      node: <OwnRow key={l.name} line={l} />,
    })),
    ...LINES.map((l) => ({
      name: l.name,
      node: <SharedRow key={l.name} line={l} badge />,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Phone>
      <Title>Budget</Title>
      <TotalAnswer />
      <SectionTitle>Dépenses prévues</SectionTitle>
      <ul className="space-y-2">{rows.map((r) => r.node)}</ul>
    </Phone>
  )
}

/* The same for both: the shared budget as a whole, a tap on « avec Sam ». */
function SharedSheet() {
  return (
    <Phone>
      <div className="glass-panel rounded-card -mx-1 space-y-4 p-4">
        <header className="flex items-center gap-3">
          <span className="bg-muted grid size-10 place-items-center rounded-full">
            <XIcon className="size-5" />
          </span>
          <b className="flex-1 text-center">Avec Sam</b>
          <span className="size-10" />
        </header>
        <AnswerFigure
          icon={<UsersIcon />}
          label="Reste à deux"
          value={euros(SHARED_LEFT)}
          tone="good"
        >
          <DuoBar
            line={{
              target: sum(LINES, (l) => l.target),
              me: sum(LINES, (l) => l.me),
              other: sum(LINES, (l) => l.other),
            }}
          />
          <Legend partial />
        </AnswerFigure>
        <ul className="space-y-2">
          {LINES.map((l) => (
            <SharedRow key={l.name} line={l} />
          ))}
        </ul>
      </div>
    </Phone>
  )
}

const meta: Meta = {
  title: 'Prototypes/Budget partagé (#562)',
  parameters: { layout: 'fullscreen' },
}
export default meta

type Story = StoryObj

export const A_Section: Story = {
  name: 'A · Section',
  render: () => <DirectionA />,
}
export const B_Melees: Story = {
  name: 'B · Mêlées',
  render: () => <DirectionB />,
}
export const Ensemble: Story = {
  name: 'Ensemble',
  render: () => <SharedSheet />,
}

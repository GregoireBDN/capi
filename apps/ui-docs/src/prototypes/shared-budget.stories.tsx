import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  AnswerFigure,
  Button,
  CategoryIcon,
  cn,
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  Clock3Icon,
  EyeOffIcon,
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

function Answer({ children }: { children?: React.ReactNode }) {
  const target = LINES.reduce((s, l) => s + l.target, 0)
  const spent = LINES.reduce((s, l) => s + l.me + l.other, 0)
  return (
    <AnswerFigure
      icon={<UsersIcon />}
      label="Reste à deux"
      value={euros(target - spent)}
      tone="good"
    >
      <DuoBar
        line={{
          target,
          me: spent - LINES.reduce((s, l) => s + l.other, 0),
          other: LINES.reduce((s, l) => s + l.other, 0),
        }}
      />
      {children}
    </AnswerFigure>
  )
}

function DuoRow({ line }: { line: Line }) {
  return (
    <li className="glass-card rounded-card flex items-center gap-2.5 p-3">
      <CategoryIcon icon={line.icon} color={line.color} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-2">
          <span className="truncate font-medium">{line.name}</span>
          <Amounts line={line} />
        </span>
        <DuoBar line={line} />
      </span>
    </li>
  )
}

/* ------------------------------------------------------------------------ */
/* A · Onglet « À deux »: the budget page gets a second tab.                */
/* ------------------------------------------------------------------------ */

function DirectionA() {
  const [tab, setTab] = React.useState<'me' | 'duo'>('duo')
  return (
    <Phone>
      <Title>Budget</Title>
      <SegmentedControl value={tab} onValueChange={setTab} fullWidth>
        <SegmentedControlItem value="me">Moi</SegmentedControlItem>
        <SegmentedControlItem value="duo">Avec Sam</SegmentedControlItem>
      </SegmentedControl>
      <Answer>
        <Legend partial />
      </Answer>
      <ul className="space-y-2">
        {LINES.map((l) => (
          <DuoRow key={l.name} line={l} />
        ))}
      </ul>
    </Phone>
  )
}

/* ------------------------------------------------------------------------ */
/* B · Dans mon budget: a card « Avec Sam » under my own lines.            */
/* ------------------------------------------------------------------------ */

function DirectionB() {
  return (
    <Phone>
      <Title>Budget</Title>
      <AnswerFigure
        icon={<TargetIcon />}
        label="Reste à dépenser"
        value="412 €"
        tone="good"
      >
        <div className="bg-muted h-2.5 overflow-hidden rounded-full">
          <span
            className="block h-full w-[64%] rounded-full"
            style={{ background: ME }}
          />
        </div>
      </AnswerFigure>
      <section className="glass-card rounded-card space-y-3 p-4">
        <header className="flex items-center gap-2">
          <span className="flex -space-x-2">
            <Monogram who="me" />
            <Monogram who="other" />
          </span>
          <span className="flex-1 font-semibold">Avec Sam</span>
          <span className="text-sm tabular-nums">
            <b>
              {euros(LINES.reduce((s, l) => s + l.target - l.me - l.other, 0))}
            </b>
            <span className="text-muted-foreground"> restants</span>
          </span>
        </header>
        <ul className="space-y-3">
          {LINES.map((l) => (
            <li key={l.name} className="flex items-center gap-2.5">
              <CategoryIcon icon={l.icon} color={l.color} size="sm" />
              <span className="min-w-0 flex-1 space-y-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate">{l.name}</span>
                  <Amounts line={l} />
                </span>
                <DuoBar line={l} thin />
              </span>
            </li>
          ))}
        </ul>
        <Legend partial />
      </section>
      <p className="text-muted-foreground px-1 text-sm">Dépenses prévues</p>
      <ul className="space-y-2 opacity-60">
        <li className="glass-card rounded-card h-14" />
        <li className="glass-card rounded-card h-14" />
      </ul>
    </Phone>
  )
}

/* ------------------------------------------------------------------------ */
/* C · Côte à côte: each line shows one bar per person.                    */
/* ------------------------------------------------------------------------ */

function DirectionC() {
  return (
    <Phone>
      <Title>Avec Sam</Title>
      <Answer>
        <Legend partial />
      </Answer>
      <ul className="space-y-2">
        {LINES.map((l) => (
          <li key={l.name} className="glass-card rounded-card space-y-2 p-3">
            <span className="flex items-center gap-2.5">
              <CategoryIcon icon={l.icon} color={l.color} />
              <span className="flex-1 truncate font-medium">{l.name}</span>
              <Amounts line={l} />
            </span>
            {(['me', 'other'] as const).map((who) => (
              <span key={who} className="flex items-center gap-2 pl-1">
                <Monogram who={who} size="sm" />
                <span className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (l[who] / l.target) * 100)}%`,
                      background: who === 'me' ? ME : OTHER,
                    }}
                  />
                </span>
                <span className="w-14 text-right text-xs tabular-nums">
                  {euros(l[who])}
                </span>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </Phone>
  )
}

/* ------------------------------------------------------------------------ */
/* The same for all three: a line's sheet and the category mapping.         */
/* ------------------------------------------------------------------------ */

function SheetFrame({
  title,
  sub,
  children,
}: {
  title: string
  sub: string
  children: React.ReactNode
}) {
  return (
    <Phone>
      <div className="glass-panel rounded-card -mx-1 space-y-4 p-4">
        <header className="flex items-center gap-3">
          <span className="bg-muted grid size-10 place-items-center rounded-full">
            <XIcon className="size-5" />
          </span>
          <span className="flex-1 text-center">
            <b className="block">{title}</b>
            <span className="text-muted-foreground text-sm">{sub}</span>
          </span>
          <span className="size-10" />
        </header>
        {children}
      </div>
    </Phone>
  )
}

function LineSheet() {
  const l = LINES[1]
  return (
    <SheetFrame
      title="Courses"
      sub={`${euros(l.me + l.other)} sur ${euros(l.target)}`}
    >
      <DuoBar line={l} />
      <ul className="space-y-2">
        <li className="glass-card rounded-card flex items-center gap-3 p-3">
          <Monogram who="me" />
          <span className="flex-1">Vous</span>
          <b className="tabular-nums">{euros(l.me)}</b>
          <ChevronRightIcon className="text-muted-foreground size-5" />
        </li>
        <li className="glass-card rounded-card flex items-center gap-3 p-3">
          <Monogram who="other" />
          <span className="flex-1">
            Sam
            <span className="text-muted-foreground flex items-center gap-1 text-xs">
              <Clock3Icon className="size-3" /> jusqu’au 18
            </span>
          </span>
          <b className="tabular-nums">{euros(l.other)}</b>
          <EyeOffIcon
            aria-label="Détail masqué"
            className="text-muted-foreground size-5"
          />
        </li>
      </ul>
      <p className="text-muted-foreground text-sm">Vos catégories</p>
      <div className="flex flex-wrap gap-2">
        {['Alimentation', 'Marché'].map((c) => (
          <span
            key={c}
            className="glass-card inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm"
          >
            <CheckIcon className="size-4" /> {c}
          </span>
        ))}
        <span className="text-muted-foreground inline-flex items-center rounded-full px-3 py-1.5 text-sm">
          + Ajouter
        </span>
      </div>
      <label className="flex items-center justify-between gap-3 text-sm">
        Montrer mes opérations à Sam
        <span className="bg-muted relative h-7 w-12 rounded-full">
          <span className="bg-card absolute top-1 left-1 size-5 rounded-full shadow" />
        </span>
      </label>
      <Button variant="secondary" className="w-full">
        Objectif
      </Button>
    </SheetFrame>
  )
}

const meta: Meta = {
  title: 'Prototypes/Budget partagé (#562)',
  parameters: { layout: 'fullscreen' },
}
export default meta

type Story = StoryObj

export const A_Onglet: Story = {
  name: 'A · Onglet',
  render: () => <DirectionA />,
}
export const B_DansMonBudget: Story = {
  name: 'B · Dans mon budget',
  render: () => <DirectionB />,
}
export const C_CoteACote: Story = {
  name: 'C · Côte à côte',
  render: () => <DirectionC />,
}
export const Ligne: Story = {
  name: 'Une ligne (tous)',
  render: () => <LineSheet />,
}

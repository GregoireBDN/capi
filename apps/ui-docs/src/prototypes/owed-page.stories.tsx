import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CalendarClockIcon,
  CheckIcon,
  HandCoinsIcon,
  HourglassIcon,
  ReceiptTextIcon,
} from 'lucide-react'
import * as React from 'react'

import { Button } from '@capi/ui/components/button'
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@capi/ui/components/segmented-control'
import { cn } from '@capi/ui/lib/utils'

/**
 * Prototype (#351): three directions for « Dépenses partagées » (Argent dû)
 * on the phone, the owner's ask of 2026-12-05 (« pas du tout bien
 * affiché »). Synthetic names and amounts. Deleted by the PR that builds
 * his choice.
 */

/* ----------------------------------------------------------------------------
 * Synthetic data
 * ------------------------------------------------------------------------- */

type Person = {
  name: string
  color: string
  /** Owed now, in euros (positive: owed to me, negative: I owe). */
  now: number
  /** Expected this month from shared recurring items. */
  expected: number
  received: number
  open: number
  days: number | null
  items?: { name: string; amount: number }[]
}

/** The screenshot's case: nothing owed now, two shared charges expected. */
const CALM: Person[] = [
  {
    name: 'Camille Martin',
    color: 'var(--chart-4)',
    now: 0,
    expected: 465,
    received: 0,
    open: 0,
    days: null,
    items: [
      { name: 'Loyer', amount: 450 },
      { name: 'Fibre', amount: 15 },
    ],
  },
]

/** A busier month: two people owe, one is owed. */
const BUSY: Person[] = [
  CALM[0],
  {
    name: 'Léo Bernard',
    color: 'var(--chart-1)',
    now: 42.5,
    expected: 0,
    received: 0,
    open: 3,
    days: 45,
  },
  {
    name: 'Inès Petit',
    color: 'var(--chart-5)',
    now: 18,
    expected: 0,
    received: 0,
    open: 1,
    days: 6,
  },
  {
    name: 'Hugo Roux',
    color: 'var(--chart-7)',
    now: -27.3,
    expected: 0,
    received: 0,
    open: 2,
    days: 12,
  },
]

const GREEN = 'var(--chart-income)'
const ORANGE = 'var(--chart-expense)'

function eur(n: number) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: n % 1 === 0 ? 0 : 2,
  }).format(n)
}

function initials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/* ----------------------------------------------------------------------------
 * Frame and shared bits
 * ------------------------------------------------------------------------- */

function Phone({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground px-4 text-xs font-medium tracking-wide uppercase">
        {label}
      </p>
      <div
        data-app-root
        className="bg-background text-foreground w-[390px] space-y-5 p-4 pb-8"
      >
        <h1 className="text-2xl font-semibold">Dépenses partagées</h1>
        {children}
      </div>
    </div>
  )
}

function Avatar({ person }: { person: Person }) {
  return (
    <span
      aria-hidden
      className="inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
      style={{ background: person.color }}
    >
      {initials(person.name)}
    </span>
  )
}

function Bar({
  value,
  max,
  color,
  ghost,
}: {
  value: number
  max: number
  color: string
  /** A lighter part after the filled one (expected, not received yet). */
  ghost?: number
}) {
  return (
    <span className="bg-muted flex h-1.5 overflow-hidden rounded-full">
      <span
        className="block h-full rounded-full"
        style={{ width: `${(value / max) * 100}%`, background: color }}
      />
      {ghost ? (
        <span
          className="block h-full rounded-full"
          style={{
            width: `${(ghost / max) * 100}%`,
            background: `color-mix(in srgb, ${color} 35%, transparent)`,
          }}
        />
      ) : null}
    </span>
  )
}

function Row({
  person,
  title,
  amount,
  color,
  bar,
  line,
}: {
  person: Person
  title?: string
  amount: React.ReactNode
  color?: string
  bar: React.ReactNode
  line: React.ReactNode
}) {
  return (
    <li className="rounded-control flex items-center gap-3 px-3 py-2">
      <Avatar person={person} />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate font-medium">
            {title ?? person.name}
          </span>
          <span
            className="shrink-0 font-semibold whitespace-nowrap tabular-nums"
            style={{ color }}
          >
            {amount}
          </span>
        </span>
        {bar}
        <span className="text-muted-foreground flex items-center gap-1 text-xs [&_svg]:size-3.5">
          {line}
        </span>
      </span>
    </li>
  )
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="glass-card rounded-card space-y-0.5 p-1">{children}</ul>
}

function Sides({ value = 'owed' }: { value?: string }) {
  return (
    <SegmentedControl
      fullWidth
      aria-label="Sens"
      value={value}
      onValueChange={() => {}}
    >
      <SegmentedControlItem value="owed">On me doit</SegmentedControlItem>
      <SegmentedControlItem value="owe">Je dois</SegmentedControlItem>
    </SegmentedControl>
  )
}

/** The empty part, the « B · Grande pastille » of the empty states thread. */
function EmptyDisc({
  line,
  action,
  small,
}: {
  line: string
  action?: string
  small?: boolean
}) {
  const color = GREEN
  return (
    <div className="glass-card rounded-card flex flex-col items-center gap-3 p-4 py-6 text-center">
      <span
        aria-hidden
        className={cn(
          'flex items-center justify-center rounded-full',
          small ? 'size-14 [&_svg]:size-7' : 'size-20 [&_svg]:size-10',
        )}
        style={{
          color: `color-mix(in oklab, ${color} 85%, var(--foreground))`,
          background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${color} 28%, transparent), color-mix(in srgb, ${color} 12%, transparent))`,
          boxShadow: `0 0.4rem 1.2rem color-mix(in srgb, ${color} 25%, transparent)`,
        }}
      >
        <CheckIcon />
      </span>
      <p className="text-base font-semibold">{line}</p>
      {action && (
        <Button size="lg" iconStart={<ReceiptTextIcon />}>
          {action}
        </Button>
      )}
    </div>
  )
}

function Hero({
  label,
  value,
  color,
}: {
  label: string
  value: number
  color: string
}) {
  return (
    <div className="glass-card rounded-card flex items-center gap-3 p-4">
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-full [&_svg]:size-6"
        style={{
          color,
          background: `color-mix(in srgb, ${color} 15%, transparent)`,
        }}
      >
        <HandCoinsIcon />
      </span>
      <span className="flex-1">
        <span className="text-muted-foreground block text-sm">{label}</span>
        <span
          className="block text-3xl font-semibold tabular-nums"
          style={{ color }}
        >
          {eur(value)}
        </span>
      </span>
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * A · Une ligne par personne: one total, one row per person; what is
 * expected this month is part of the person's row (pale bar, « Prévu »).
 * ------------------------------------------------------------------------- */

function lineA(p: Person) {
  if (p.now > 0)
    return (
      <>
        <ReceiptTextIcon aria-hidden /> {p.open}
        <span className="mx-1">·</span>
        <HourglassIcon aria-hidden />{' '}
        <span className={cn(p.days! > 30 && 'text-foreground font-medium')}>
          {p.days} j
        </span>
      </>
    )
  return (
    <>
      <CalendarClockIcon aria-hidden /> Prévu fin décembre
    </>
  )
}

function DirectionA({ people, label }: { people: Person[]; label: string }) {
  const mine = people.filter((p) => p.now > 0 || p.expected > 0)
  const total = mine.reduce((s, p) => s + p.now + p.expected - p.received, 0)
  const max = Math.max(...mine.map((p) => p.now + p.expected))
  return (
    <Phone label={label}>
      <Sides />
      <Hero label="On me doit" value={total} color={GREEN} />
      <List>
        {mine.map((p) => (
          <Row
            key={p.name}
            person={p}
            amount={eur(p.now + p.expected)}
            color={GREEN}
            bar={
              <Bar
                value={p.now + p.received}
                ghost={p.expected - p.received}
                max={max}
                color={GREEN}
              />
            }
            line={lineA(p)}
          />
        ))}
      </List>
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * B · Le mois d'abord: this month's expected repayments as a ring, one
 * row per shared charge; then what is owed now, or a small « rien »
 * disc when nothing is.
 * ------------------------------------------------------------------------- */

function Ring({ received, total }: { received: number; total: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  const part = total > 0 ? received / total : 0
  return (
    <svg viewBox="0 0 80 80" className="size-20 shrink-0 -rotate-90">
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke="var(--muted)"
        strokeWidth="8"
      />
      <circle
        cx="40"
        cy="40"
        r={r}
        fill="none"
        stroke={GREEN}
        strokeWidth="8"
        strokeLinecap="round"
        strokeDasharray={`${Math.max(part * c, 0.01)} ${c}`}
      />
    </svg>
  )
}

function DirectionB({ people, label }: { people: Person[]; label: string }) {
  const expected = people.filter((p) => p.expected > 0)
  const total = expected.reduce((s, p) => s + p.expected, 0)
  const received = expected.reduce((s, p) => s + p.received, 0)
  const owing = people.filter((p) => p.now > 0)
  const maxNow = Math.max(1, ...owing.map((p) => p.now))
  const items = expected.flatMap((p) =>
    (p.items ?? []).map((item) => ({ ...item, person: p })),
  )
  const maxItem = Math.max(...items.map((i) => i.amount))
  return (
    <Phone label={label}>
      <Sides />
      <div className="glass-card rounded-card space-y-3 p-4">
        <div className="flex items-center gap-4">
          <Ring received={received} total={total} />
          <span>
            <span className="text-muted-foreground block text-sm">
              Décembre
            </span>
            <span className="block text-3xl font-semibold tabular-nums">
              {eur(received)}
              <span className="text-muted-foreground text-lg font-normal">
                {' '}
                / {eur(total)}
              </span>
            </span>
          </span>
        </div>
        <ul className="-mx-2 space-y-0.5">
          {items.map((item) => (
            <Row
              key={item.name}
              person={item.person}
              title={item.name}
              amount={eur(item.amount)}
              bar={
                <Bar
                  value={0}
                  ghost={item.amount}
                  max={maxItem}
                  color={GREEN}
                />
              }
              line={
                <>
                  <span>{item.person.name.split(' ')[0]}</span>
                  <span className="mx-1">·</span>
                  <CalendarClockIcon aria-hidden /> 31 déc.
                </>
              }
            />
          ))}
        </ul>
      </div>
      {owing.length > 0 ? (
        <List>
          {owing.map((p) => (
            <Row
              key={p.name}
              person={p}
              amount={eur(p.now)}
              color={GREEN}
              bar={<Bar value={p.now} max={maxNow} color={GREEN} />}
              line={lineA(p)}
            />
          ))}
        </List>
      ) : (
        <EmptyDisc small line="Rien d’autre en cours" />
      )}
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * C · Balance: no « On me doit / Je dois » switch. One bar weighs both
 * sides (green owed to me, orange I owe), one list with everyone.
 * ------------------------------------------------------------------------- */

function DirectionC({ people, label }: { people: Person[]; label: string }) {
  const value = (p: Person) => p.now + p.expected - p.received
  const toMe = people.filter((p) => value(p) > 0)
  const iOwe = people.filter((p) => value(p) < 0)
  const sumMe = toMe.reduce((s, p) => s + value(p), 0)
  const sumOwe = Math.abs(iOwe.reduce((s, p) => s + value(p), 0))
  const max = Math.max(...people.map((p) => Math.abs(value(p))))
  const sorted = [...people].sort((a, b) => value(b) - value(a))
  return (
    <Phone label={label}>
      <div className="glass-card rounded-card space-y-3 p-4">
        <div className="flex items-end justify-between">
          <span>
            <span className="text-muted-foreground block text-sm">
              On me doit
            </span>
            <span
              className="block text-2xl font-semibold tabular-nums"
              style={{ color: GREEN }}
            >
              {eur(sumMe)}
            </span>
          </span>
          <span className="text-right">
            <span className="text-muted-foreground block text-sm">Je dois</span>
            <span
              className="block text-2xl font-semibold tabular-nums"
              style={{ color: sumOwe > 0 ? ORANGE : undefined }}
            >
              {eur(sumOwe)}
            </span>
          </span>
        </div>
        <span className="flex h-3 gap-1 overflow-hidden rounded-full">
          <span
            className="rounded-full"
            style={{ flex: sumMe || 0.001, background: GREEN }}
          />
          <span
            className={cn('rounded-full', sumOwe === 0 && 'bg-muted')}
            style={{
              flex: sumOwe || sumMe * 0.02 || 1,
              background: sumOwe ? ORANGE : undefined,
            }}
          />
        </span>
      </div>
      <List>
        {sorted.map((p) => {
          const v = value(p)
          const color = v >= 0 ? GREEN : ORANGE
          return (
            <Row
              key={p.name}
              person={p}
              amount={`${v >= 0 ? '+' : '−'}${eur(Math.abs(v))}`}
              color={color}
              bar={
                p.expected > 0 && p.now === 0 ? (
                  <Bar value={0} ghost={p.expected} max={max} color={color} />
                ) : (
                  <Bar value={Math.abs(v)} max={max} color={color} />
                )
              }
              line={
                p.now !== 0 ? (
                  lineA({ ...p, now: Math.abs(p.now) })
                ) : (
                  <>
                    <CalendarClockIcon aria-hidden /> Prévu fin décembre
                  </>
                )
              }
            />
          )
        })}
      </List>
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * Stories
 * ------------------------------------------------------------------------- */

function Pair({
  Direction,
}: {
  Direction: React.ComponentType<{ people: Person[]; label: string }>
}) {
  return (
    <div className="flex flex-wrap items-start gap-6">
      <Direction people={CALM} label="Comme aujourd’hui" />
      <Direction people={BUSY} label="Un mois chargé" />
    </div>
  )
}

const meta = {
  title: 'Prototypes/Argent dû',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const A: Story = { render: () => <Pair Direction={DirectionA} /> }
export const B: Story = { render: () => <Pair Direction={DirectionB} /> }
export const C: Story = { render: () => <Pair Direction={DirectionC} /> }
export const Vide: Story = {
  render: () => (
    <Phone label="Rien du tout">
      <Sides />
      <EmptyDisc
        line="Personne ne vous doit rien"
        action="Partager une dépense"
      />
    </Phone>
  ),
}

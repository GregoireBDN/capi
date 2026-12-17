import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, cn, IconDisc, SplitBar } from '@capi/ui'
import {
  ArrowLeftIcon,
  CalendarClockIcon,
  CheckIcon,
  ChevronDownIcon,
  ShareIcon,
} from 'lucide-react'
import { useState } from 'react'

/* Prototype for #1178 (to choose only, deleted by the PR that builds the
 * choice): pick the charges to settle ahead, see the transfer to ask, send
 * the recap as an image. Synthetic data. */

const GREEN = 'text-emerald-700 dark:text-emerald-400'
const ORANGE = 'text-orange-700 dark:text-orange-400'

type Line = {
  id: string
  name: string
  day: string
  share: number
  color: string
  who: 'me' | 'them'
}

const THEIRS: Line[] = [
  {
    id: 'loyer',
    name: 'Loyer',
    day: '8 déc.',
    share: 45000,
    color: '#6366f1',
    who: 'me',
  },
  {
    id: 'courses',
    name: 'Courses',
    day: '7 déc.',
    share: 5912,
    color: '#16a34a',
    who: 'me',
  },
  {
    id: 'refuge',
    name: 'Refuges',
    day: '8 déc.',
    share: 14050,
    color: '#0ea5e9',
    who: 'me',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    day: '16 déc.',
    share: 750,
    color: '#dc2626',
    who: 'me',
  },
]
const MINE: Line[] = [
  {
    id: 'sport',
    name: 'Salle de sport',
    day: '1 déc.',
    share: 1500,
    color: '#f97316',
    who: 'them',
  },
  {
    id: 'essence',
    name: 'Carburant',
    day: '11 déc.',
    share: 4320,
    color: '#ca8a04',
    who: 'them',
  },
]
const COMING: Line[] = [
  {
    id: 'fibre',
    name: 'Fibre',
    day: '31 déc.',
    share: 1500,
    color: '#0891b2',
    who: 'me',
  },
  {
    id: 'energie',
    name: 'Énergie',
    day: '31 déc.',
    share: 1432,
    color: '#eab308',
    who: 'me',
  },
  {
    id: 'ia',
    name: 'Assistant IA',
    day: '31 déc.',
    share: 1000,
    color: '#8b5cf6',
    who: 'me',
  },
  {
    id: 'musique',
    name: 'Musique',
    day: '3 janv.',
    share: 599,
    color: '#ec4899',
    who: 'me',
  },
]
const PAID = 42500

const sum = (lines: Line[]) => lines.reduce((s, l) => s + l.share, 0)
const eur = (cents: number) =>
  new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(
    cents / 100,
  )
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${eur(Math.abs(cents))}`

/** This month's charges ticked by default (« régler d'avance par défaut »). */
function useTicks() {
  const [on, setOn] = useState(
    () =>
      new Set(COMING.filter((c) => c.day.endsWith('déc.')).map((c) => c.id)),
  )
  const toggle = (id: string) =>
    setOn((before) => {
      const next = new Set(before)
      if (!next.delete(id)) next.add(id)
      return next
    })
  const ticked = COMING.filter((c) => on.has(c.id))
  const net = sum(THEIRS) - sum(MINE) - PAID + sum(ticked)
  return { on, toggle, ticked, net }
}

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-background min-h-[100dvh] w-full">
      <div className="glass-panel mx-auto min-h-[100dvh] w-full max-w-[30rem] rounded-t-[1.4rem] px-4 pt-2 pb-8">
        <div className="bg-muted-foreground/30 mx-auto mb-3 h-[5px] w-9 rounded-full" />
        <p className="mb-3 text-center text-base font-semibold">Le virement</p>
        {children}
      </div>
    </div>
  )
}

/** Camille → Vous, the figure to transfer. */
function Hero({ net, compact }: { net: number; compact?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-2 py-2">
      <div className="flex items-center gap-2">
        <IconDisc color="#d4a017" monogram="Camille" size="md" />
        <span className="bg-emerald-600/70 h-[3px] w-14 rounded-full" />
        <ArrowLeftIcon
          aria-hidden
          className="size-4 rotate-180 text-emerald-600"
        />
        <IconDisc color="#3b5bdb" monogram="Vous" size="md" />
      </div>
      <p
        className={cn(
          'font-figure tabular-nums leading-none',
          compact ? 'text-[2.2rem]' : 'text-[2.6rem]',
          GREEN,
        )}
      >
        {eur(net)}
      </p>
    </div>
  )
}

function Row({
  line,
  sign,
  dim,
  trailing,
  onClick,
}: {
  line: Line
  sign: 1 | -1
  dim?: boolean
  trailing?: React.ReactNode
  onClick?: () => void
}) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={cn(
        'flex min-h-11 w-full items-center gap-3 text-left',
        dim && 'opacity-45',
      )}
    >
      <IconDisc color={line.color} monogram={line.name} size="sm" tone="tint" />
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {line.name}
        <span className="text-muted-foreground ml-1.5 text-xs font-normal">
          {line.day}
        </span>
      </span>
      <span
        className={cn(
          'text-sm font-semibold tabular-nums',
          dim
            ? 'text-muted-foreground line-through'
            : sign > 0
              ? GREEN
              : ORANGE,
        )}
      >
        {signed(sign * line.share)}
      </span>
      {trailing}
    </Tag>
  )
}

function Tick({ on }: { on: boolean }) {
  return (
    <span
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-full',
        on ? 'bg-primary text-primary-foreground' : 'glass-bar',
      )}
    >
      {on && <CheckIcon aria-hidden className="size-3.5" />}
    </span>
  )
}

function Section({
  title,
  icon,
  total,
  children,
}: {
  title: string
  icon?: React.ReactNode
  total: number
  children: React.ReactNode
}) {
  return (
    <section className="space-y-0.5">
      <h3 className="text-muted-foreground flex items-center gap-1.5 pt-3 text-xs font-semibold">
        {icon}
        <span className="flex-1">{title}</span>
        <span className="tabular-nums">{signed(total)}</span>
      </h3>
      {children}
    </section>
  )
}

function Share() {
  return (
    <div className="space-y-2 pt-5">
      <Button className="w-full" iconStart={<ShareIcon />}>
        Envoyer en image
      </Button>
    </div>
  )
}

/* A · La liste: the recap itself is the sheet; charges to come are rows with a
 * round tick, unticked ones fade and are struck. */
function ListDirection() {
  const { on, toggle, net } = useTicks()
  return (
    <Phone>
      <Hero net={net} />
      <Section title="Vous avez payé" total={sum(THEIRS)}>
        {THEIRS.map((l) => (
          <Row key={l.id} line={l} sign={1} />
        ))}
      </Section>
      <Section title="Camille a payé" total={-sum(MINE)}>
        {MINE.map((l) => (
          <Row key={l.id} line={l} sign={-1} />
        ))}
      </Section>
      <Section
        title="À venir"
        icon={<CalendarClockIcon aria-hidden className="size-3.5" />}
        total={sum(COMING.filter((c) => on.has(c.id)))}
      >
        {COMING.map((l) => (
          <Row
            key={l.id}
            line={l}
            sign={1}
            dim={!on.has(l.id)}
            onClick={() => toggle(l.id)}
            trailing={<Tick on={on.has(l.id)} />}
          />
        ))}
      </Section>
      <Section title="Déjà viré" total={-PAID}>
        <span />
      </Section>
      <Share />
    </Phone>
  )
}

/* B · Les pastilles: the figure and one bar; charges to come are pills to tap
 * (like the welcome screen); the detail folds away. */
function PillsDirection() {
  const { on, toggle, ticked, net } = useTicks()
  const [open, setOpen] = useState(false)
  const today = sum(THEIRS) - sum(MINE) - PAID
  return (
    <Phone>
      <Hero net={net} />
      <SplitBar
        size="lg"
        gap
        parts={[
          { key: 'today', value: today, color: 'var(--color-emerald-600)' },
          {
            key: 'coming',
            value: sum(ticked),
            color: 'var(--color-emerald-600)',
            fill: 'pale',
          },
        ]}
      />
      <div className="text-muted-foreground mt-1.5 flex justify-between text-xs tabular-nums">
        <span>Aujourd’hui {eur(today)}</span>
        <span className="flex items-center gap-1">
          <CalendarClockIcon aria-hidden className="size-3.5" />
          {eur(sum(ticked))}
        </span>
      </div>
      <p className="text-muted-foreground pt-5 pb-2 text-xs font-semibold">
        Régler d’avance
      </p>
      <div className="flex flex-wrap gap-2">
        {COMING.map((l) => {
          const active = on.has(l.id)
          return (
            <button
              key={l.id}
              type="button"
              onClick={() => toggle(l.id)}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-full py-1 pr-3 pl-1',
                active ? 'glass-card' : 'glass-bar text-muted-foreground',
              )}
            >
              <IconDisc
                color={l.color}
                monogram={l.name}
                size="sm"
                tone="tint"
              />
              <span className="text-sm font-medium">{l.name}</span>
              <span className="text-sm tabular-nums">{eur(l.share)}</span>
              {active && (
                <CheckIcon aria-hidden className="text-primary size-4" />
              )}
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="text-muted-foreground flex min-h-11 w-full items-center gap-1.5 pt-4 text-xs font-semibold"
      >
        <span className="flex-1 text-left">Le détail</span>
        <ChevronDownIcon
          aria-hidden
          className={cn('size-4 transition-transform', open && 'rotate-180')}
        />
      </button>
      {open && (
        <div>
          {THEIRS.map((l) => (
            <Row key={l.id} line={l} sign={1} />
          ))}
          {MINE.map((l) => (
            <Row key={l.id} line={l} sign={-1} />
          ))}
        </div>
      )}
      <Share />
    </Phone>
  )
}

/* C · Le calcul: four signed lines that add up to the transfer; each folds
 * out, « À venir » open with its ticks. */
function SumDirection() {
  const { on, toggle, ticked, net } = useTicks()
  const [open, setOpen] = useState<string | null>('coming')
  const lines = [
    {
      key: 'theirs',
      label: 'Vous avez payé',
      cents: sum(THEIRS),
      rows: THEIRS,
      sign: 1 as const,
    },
    {
      key: 'mine',
      label: 'Camille a payé',
      cents: -sum(MINE),
      rows: MINE,
      sign: -1 as const,
    },
    {
      key: 'paid',
      label: 'Déjà viré',
      cents: -PAID,
      rows: [],
      sign: -1 as const,
    },
    {
      key: 'coming',
      label: 'À venir',
      cents: sum(ticked),
      rows: COMING,
      sign: 1 as const,
    },
  ]
  return (
    <Phone>
      <div className="glass-card space-y-0 rounded-[1.1rem] px-3 py-1">
        {lines.map((line) => (
          <div key={line.key}>
            <button
              type="button"
              onClick={() => setOpen(open === line.key ? null : line.key)}
              className="flex min-h-12 w-full items-center gap-2 text-left"
            >
              {line.key === 'coming' && (
                <CalendarClockIcon
                  aria-hidden
                  className="size-4 text-muted-foreground"
                />
              )}
              <span className="flex-1 text-sm font-medium">{line.label}</span>
              <span
                className={cn(
                  'text-base font-semibold tabular-nums',
                  line.cents >= 0 ? GREEN : ORANGE,
                )}
              >
                {signed(line.cents)}
              </span>
              {line.rows.length > 0 && (
                <ChevronDownIcon
                  aria-hidden
                  className={cn(
                    'text-muted-foreground size-4',
                    open === line.key && 'rotate-180',
                  )}
                />
              )}
            </button>
            {open === line.key && line.rows.length > 0 && (
              <div className="pb-2 pl-1">
                {line.rows.map((l) =>
                  line.key === 'coming' ? (
                    <Row
                      key={l.id}
                      line={l}
                      sign={1}
                      dim={!on.has(l.id)}
                      onClick={() => toggle(l.id)}
                      trailing={<Tick on={on.has(l.id)} />}
                    />
                  ) : (
                    <Row key={l.id} line={l} sign={line.sign} />
                  ),
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="flex items-baseline justify-between px-3 pt-4">
        <span className="text-base font-semibold">Camille vous vire</span>
        <span className={cn('font-figure text-[2rem] tabular-nums', GREEN)}>
          {eur(net)}
        </span>
      </div>
      <Share />
    </Phone>
  )
}

/* The image sent (same for every direction): light, fixed width, no
 * buttons. */
function Picture() {
  const { ticked, net } = useTicks()
  return (
    <div className="bg-background w-[390px] p-5">
      <p className="text-muted-foreground text-xs">Décembre 2026</p>
      <p className="mt-1 text-xl font-semibold">Camille → Vous</p>
      <Hero net={net} compact />
      <Section title="Vous avez payé, sa part" total={sum(THEIRS)}>
        {THEIRS.map((l) => (
          <Row key={l.id} line={l} sign={1} />
        ))}
      </Section>
      <Section title="Camille a payé, votre part" total={-sum(MINE)}>
        {MINE.map((l) => (
          <Row key={l.id} line={l} sign={-1} />
        ))}
      </Section>
      <Section
        title="À venir, réglé d’avance"
        icon={<CalendarClockIcon aria-hidden className="size-3.5" />}
        total={sum(ticked)}
      >
        {ticked.map((l) => (
          <Row key={l.id} line={l} sign={1} />
        ))}
      </Section>
      <Section title="Déjà viré" total={-PAID}>
        <span />
      </Section>
      <p className="text-muted-foreground pt-5 text-center text-[11px]">Capi</p>
    </div>
  )
}

const meta = {
  title: 'Prototypes/Récap du virement (#1178)',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const ALaListe: Story = {
  name: 'A · La liste',
  render: () => <ListDirection />,
}
export const BLesPastilles: Story = {
  name: 'B · Les pastilles',
  render: () => <PillsDirection />,
}
export const CLeCalcul: Story = {
  name: 'C · Le calcul',
  render: () => <SumDirection />,
}
export const Image: Story = {
  name: 'L’image envoyée',
  render: () => <Picture />,
}

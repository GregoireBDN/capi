/**
 * Prototype (#940, #351): an envelope's itemised estimate. Three directions
 * for the owner to choose from; the PR that builds his choice deletes this
 * file. Synthetic figures only.
 */
import { Card, CardContent, CardHeader, CardTitle } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  BedDoubleIcon,
  CarFrontIcon,
  ChevronLeftIcon,
  MinusIcon,
  MountainSnowIcon,
  PencilIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TentIcon,
  TrainFrontIcon,
  UtensilsIcon,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'

interface Line {
  id: string
  label: string
  cents: number
  icon: LucideIcon
  color: string
}

const LINES: Line[] = [
  { id: 'huts', label: 'Refuges', cents: 39500, icon: TentIcon, color: 'var(--chart-1)' },
  { id: 'lodging', label: 'Logement vallée', cents: 30000, icon: BedDoubleIcon, color: 'var(--chart-7)' },
  { id: 'car', label: 'Voiture', cents: 21500, icon: CarFrontIcon, color: 'var(--chart-4)' },
  { id: 'food', label: 'Repas', cents: 20000, icon: UtensilsIcon, color: 'var(--chart-2)' },
  { id: 'activities', label: 'Activités', cents: 15000, icon: SparklesIcon, color: 'var(--chart-3)' },
  { id: 'tram', label: 'Train', cents: 6000, icon: TrainFrontIcon, color: 'var(--chart-6)' },
  { id: 'training', label: 'Week-end prépa', cents: 5000, icon: MountainSnowIcon, color: 'var(--chart-5)' },
  { id: 'insurance', label: 'Assurance', cents: 4000, icon: ShieldCheckIcon, color: 'var(--chart-other)' },
]
const MARGIN_RATE = 0.1
const SAVED = 42000
const ENVELOPE_COLOR = 'var(--chart-1)'

const euros = new Intl.NumberFormat('fr-FR', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
})
const eur = (cents: number) => euros.format(Math.round(cents / 100))

const HATCHED = `repeating-linear-gradient(135deg, color-mix(in srgb, var(--muted-foreground) 45%, transparent) 0 3px, transparent 3px 6px)`

function useLines() {
  const [lines, setLines] = useState(LINES)
  const sum = lines.reduce((s, l) => s + l.cents, 0)
  const margin = Math.round((sum * MARGIN_RATE) / 1000) * 1000
  const step = (id: string, delta: number) =>
    setLines((ls) =>
      ls.map((l) =>
        l.id === id ? { ...l, cents: Math.max(1000, l.cents + delta) } : l,
      ),
    )
  return { lines, sum, margin, target: sum + margin, step }
}

function Disc({ icon: Icon, color, size = 'md' }: { icon: LucideIcon; color: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full',
        size === 'lg' ? 'size-14 [&_svg]:size-7' : size === 'md' ? 'size-9 [&_svg]:size-4' : 'size-7 [&_svg]:size-[0.8rem]',
      )}
      style={{ color, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
    >
      <Icon />
    </span>
  )
}

function Header() {
  return (
    <div className="space-y-1">
      <p className="text-muted-foreground flex items-center gap-1 text-sm">
        <ChevronLeftIcon className="size-4" /> Épargne
      </p>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Montagne</h1>
        <span className="glass-bar grid size-11 place-items-center rounded-full">
          <PencilIcon className="size-4" />
        </span>
      </div>
      <p className="text-muted-foreground text-sm">Pour juillet 2027</p>
    </div>
  )
}

function Round({ kind }: { kind: 'add' | 'withdraw' }) {
  return (
    <span className="flex flex-col items-center gap-1.5 text-xs font-medium">
      <span
        className="grid size-14 place-items-center rounded-full [&_svg]:size-6"
        style={{
          background: kind === 'add' ? ENVELOPE_COLOR : `color-mix(in srgb, ${ENVELOPE_COLOR} 14%, transparent)`,
          color: kind === 'add' ? 'white' : ENVELOPE_COLOR,
        }}
      >
        {kind === 'add' ? <PlusIcon /> : <MinusIcon />}
      </span>
      {kind === 'add' ? 'Ajouter' : 'Retirer'}
    </span>
  )
}

/** The envelope's first card as today (« A. Jauge »), its target = the lines. */
function Hero({ target, bar }: { target: number; bar?: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <Disc icon={MountainSnowIcon} color={ENVELOPE_COLOR} size="lg" />
          <p>
            <span className="block text-3xl font-semibold tabular-nums">{eur(SAVED)}</span>
            <span className="text-muted-foreground text-sm">sur {eur(target)}</span>
          </p>
        </div>
        {bar ?? (
          <div className="bg-muted h-2.5 overflow-hidden rounded-full">
            <span className="block h-full rounded-full" style={{ width: `${(SAVED / target) * 100}%`, background: ENVELOPE_COLOR }} />
          </div>
        )}
        <p className="text-sm font-medium">{eur((target - SAVED) / 7)} par mois pendant 7 mois</p>
        <div className="flex justify-center gap-10 pt-1">
          <Round kind="add" />
          <Round kind="withdraw" />
        </div>
      </CardContent>
    </Card>
  )
}

function Stepper({ onStep, color }: { onStep: (d: number) => void; color: string }) {
  return (
    <span className="flex items-center gap-2">
      {[-1000, 1000].map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => onStep(d)}
          className="grid size-11 place-items-center rounded-full [&_svg]:size-5"
          style={{
            background: d > 0 ? color : `color-mix(in srgb, ${color} 14%, transparent)`,
            color: d > 0 ? 'white' : color,
          }}
          aria-label={d > 0 ? '+ 10 €' : '− 10 €'}
        >
          {d > 0 ? <PlusIcon /> : <MinusIcon />}
        </button>
      ))}
    </span>
  )
}

function AddLine() {
  return (
    <p className="text-primary flex items-center gap-2 pt-1 text-sm font-medium">
      <span className="bg-primary/10 grid size-9 place-items-center rounded-full">
        <PlusIcon className="size-4" />
      </span>
      Une ligne
    </p>
  )
}

/* ------------------------------------------------------------------ A */

/** A · Lignes à barres: a row per line (icon, name, amount, a bar), tap = ± 10 €. */
function DirectionA({ openId = 'huts' }: { openId?: string }) {
  const { lines, margin, target, step } = useLines()
  const [open, setOpen] = useState<string | null>(openId)
  const max = Math.max(...lines.map((l) => l.cents))
  return (
    <>
      <Hero target={target} />
      <Card>
        <CardHeader>
          <CardTitle>Estimation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {lines.map((l) => (
            <div key={l.id} className={cn('rounded-xl', open === l.id && 'glass-bar -mx-2 px-2 py-2')}>
              <button type="button" onClick={() => setOpen(open === l.id ? null : l.id)} className="flex w-full items-center gap-3 text-left">
                <Disc icon={l.icon} color={l.color} />
                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate font-medium">{l.label}</span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">{eur(l.cents)}</span>
                  </span>
                  <span className="bg-muted block h-1.5 overflow-hidden rounded-full">
                    <span className="block h-full rounded-full" style={{ width: `${(l.cents / max) * 100}%`, background: l.color }} />
                  </span>
                </span>
              </button>
              {open === l.id && (
                <div className="flex justify-end pt-2">
                  <Stepper color={l.color} onStep={(d) => step(l.id, d)} />
                </div>
              )}
            </div>
          ))}
          <div className="flex items-center gap-3">
            <span className="size-9 shrink-0 rounded-full" style={{ background: HATCHED }} />
            <span className="min-w-0 flex-1 space-y-1.5">
              <span className="flex items-baseline justify-between gap-2">
                <span className="text-muted-foreground">Marge 10 %</span>
                <span className="font-semibold tabular-nums">{eur(margin)}</span>
              </span>
              <span className="block h-1.5 rounded-full" style={{ width: `${(margin / max) * 100}%`, background: HATCHED }} />
            </span>
          </div>
          <AddLine />
        </CardContent>
      </Card>
    </>
  )
}

/* ------------------------------------------------------------------ B */

/** B · Barre empilée: the gauge becomes the estimate, coloured by line; a light legend. */
function DirectionB() {
  const { lines, margin, target } = useLines()
  const savedRatio = SAVED / target
  const bar = (
    <div className="space-y-1.5">
      <div className="relative flex h-4 w-full gap-0.5 overflow-hidden rounded-full">
        {lines.map((l) => (
          <span key={l.id} className="h-full first:rounded-l-full" style={{ flexGrow: l.cents, flexBasis: 0, background: `color-mix(in srgb, ${l.color} 30%, transparent)` }} />
        ))}
        <span className="h-full rounded-r-full" style={{ flexGrow: margin, flexBasis: 0, background: HATCHED }} />
        <span className="absolute inset-y-0 left-0 flex gap-0.5 overflow-hidden rounded-l-full" style={{ width: `${savedRatio * 100}%` }}>
          {lines.map((l) => (
            <span key={l.id} className="h-full shrink-0" style={{ width: `${(l.cents / target) * 100 / savedRatio}%`, background: l.color }} />
          ))}
        </span>
      </div>
    </div>
  )
  return (
    <>
      <Hero target={target} bar={bar} />
      <Card>
        <CardContent className="space-y-2.5">
          {lines.map((l) => (
            <div key={l.id} className="flex items-center gap-2.5">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: l.color }} />
              <span className="min-w-0 flex-1 truncate">{l.label}</span>
              <span className="font-semibold tabular-nums">{eur(l.cents)}</span>
              <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">{Math.round((l.cents / target) * 100)} %</span>
            </div>
          ))}
          <div className="flex items-center gap-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: HATCHED }} />
            <span className="text-muted-foreground min-w-0 flex-1">Marge 10 %</span>
            <span className="font-semibold tabular-nums">{eur(margin)}</span>
            <span className="text-muted-foreground w-10 text-right text-xs tabular-nums">{Math.round((margin / target) * 100)} %</span>
          </div>
          <AddLine />
        </CardContent>
      </Card>
    </>
  )
}

/* ------------------------------------------------------------------ C */

/** C · Pilules: each line a glass pill with − / + always at hand, like « Budgets suivis ». */
function DirectionC() {
  const { lines, margin, target, step } = useLines()
  const max = Math.max(...lines.map((l) => l.cents))
  return (
    <>
      <Hero target={target} />
      <div className="space-y-2.5">
        <h2 className="px-1 text-base font-semibold">Estimation</h2>
        {lines.map((l) => (
          <div key={l.id} className="glass-bar relative flex h-14 items-center overflow-hidden rounded-full">
            <span
              aria-hidden
              className="glass-pill absolute inset-y-1 left-1 rounded-full"
              style={{ ['--fill' as string]: l.color, width: `calc(${(l.cents / max) * 100}% - 0.5rem)`, minWidth: '2.6rem' }}
            />
            <span className="relative flex min-w-0 flex-1 items-center gap-2 pl-3.5">
              <l.icon aria-hidden className="size-4 shrink-0" style={{ color: l.color }} />
              <span className="min-w-0 flex-1 truncate font-medium">{l.label}</span>
            </span>
            <span className="relative flex items-center pr-0.5">
              <button type="button" onClick={() => step(l.id, -1000)} className="text-muted-foreground grid size-10 place-items-center touch-hitbox relative" aria-label="− 10 €">
                <MinusIcon className="size-4" />
              </button>
              <span className="w-[2.9rem] text-center font-semibold tabular-nums">{eur(l.cents)}</span>
              <button type="button" onClick={() => step(l.id, 1000)} className="grid size-10 place-items-center touch-hitbox relative" aria-label="+ 10 €" style={{ color: l.color }}>
                <PlusIcon className="size-4" />
              </button>
            </span>
          </div>
        ))}
        <div className="flex h-14 items-center gap-2.5 rounded-full px-1.5">
          <span className="size-9 shrink-0 rounded-full" style={{ background: HATCHED }} />
          <span className="text-muted-foreground flex-1">Marge 10 %</span>
          <span className="pr-14 font-semibold tabular-nums">{eur(margin)}</span>
        </div>
        <div className="px-1.5">
          <AddLine />
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ frames */

function Frame({ children, width }: { children: React.ReactNode; width: number }) {
  return (
    <div data-app-root className="bg-background text-foreground min-h-screen p-4" style={{ width }}>
      <div className="mx-auto max-w-[40rem] space-y-6">
        <Header />
        {children}
      </div>
    </div>
  )
}

const meta = {
  title: 'Prototypes/Enveloppe › Estimation (#940)',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

const DIRECTIONS = { A: DirectionA, B: DirectionB, C: DirectionC }

function make(key: keyof typeof DIRECTIONS, width: number): Story {
  const D = DIRECTIONS[key]
  return { render: () => <Frame width={width}><D /></Frame> }
}

export const APhone = make('A', 390)
export const ADesktop = make('A', 1280)
export const BPhone = make('B', 390)
export const BDesktop = make('B', 1280)
export const CPhone = make('C', 390)
export const CDesktop = make('C', 1280)

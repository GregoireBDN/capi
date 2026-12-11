import type { Meta, StoryObj } from '@storybook/react-vite'
import { AnswerFigure, CategoryIcon, cn } from '@capi/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  LockIcon,
  RepeatIcon,
  SparklesIcon,
  TargetIcon,
} from 'lucide-react'

/**
 * Prototypes: budgets linked to Abonnements (pre-filled targets, fixed
 * charges in the budget). Deleted by the PR that builds the owner's choice
 * (#351).
 */
const meta: Meta = {
  title: 'Prototypes/Budget et abonnements',
  parameters: { layout: 'fullscreen' },
}
export default meta

type Fixed = { name: string; euros: number; paid: boolean; day?: number }
type Line = {
  name: string
  icon: string
  color: string
  target: number
  /** Spent so far, fixed charges included. */
  spent: number
  fixed: Fixed[]
  /** Average of the variable part over the last months. */
  average: number
}

const LINES: Line[] = [
  {
    name: 'Logement',
    icon: 'house',
    color: 'var(--chart-1)',
    target: 700,
    spent: 650,
    average: 20,
    fixed: [
      { name: 'Loyer', euros: 650, paid: true },
      { name: 'Assurance', euros: 12, paid: false, day: 15 },
    ],
  },
  {
    name: 'Abonnements',
    icon: 'repeat',
    color: 'var(--chart-7)',
    target: 45,
    spent: 26,
    average: 0,
    fixed: [
      { name: 'Netflix', euros: 14, paid: true },
      { name: 'Spotify', euros: 12, paid: true },
      { name: 'iCloud', euros: 3, paid: false, day: 20 },
      { name: 'Free', euros: 10, paid: false, day: 22 },
    ],
  },
  {
    name: 'Énergie',
    icon: 'zap',
    color: 'var(--chart-4)',
    target: 90,
    spent: 0,
    average: 0,
    fixed: [{ name: 'EDF', euros: 78, paid: false, day: 18 }],
  },
  {
    name: 'Courses',
    icon: 'shopping-cart',
    color: 'var(--chart-2)',
    target: 350,
    spent: 140,
    average: 340,
    fixed: [],
  },
  {
    name: 'Transports',
    icon: 'train-front',
    color: 'var(--chart-3)',
    target: 80,
    spent: 61,
    average: 35,
    fixed: [{ name: 'Navigo', euros: 43, paid: true }],
  },
  {
    name: 'Sorties',
    icon: 'party-popper',
    color: 'var(--chart-5)',
    target: 120,
    spent: 95,
    average: 110,
    fixed: [],
  },
]

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const fixedOf = (l: Line) => sum(l.fixed.map((f) => f.euros))
const toCome = (l: Line) => sum(l.fixed.filter((f) => !f.paid).map((f) => f.euros))
const eur = (n: number) => `${n.toLocaleString('fr-FR')} €`

const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)'

/** A monogram, filled when its charge came in, ringed when still to come. */
function Mono({ f, color, size = 'sm' }: { f: Fixed; color: string; size?: 'sm' | 'md' }) {
  return (
    <span
      title={f.name}
      className={cn(
        'relative grid shrink-0 place-items-center rounded-full leading-none font-semibold',
        size === 'sm' ? 'size-5 text-[0.55rem]' : 'size-7 text-xs',
        f.paid ? 'text-white' : 'border-[1.5px] border-dashed',
      )}
      style={
        f.paid
          ? { backgroundColor: color }
          : { borderColor: color, color }
      }
    >
      {f.name[0]}
      {f.paid && size === 'md' && (
        <span className="bg-chart-delta-good absolute -right-1 -bottom-1 grid size-3.5 place-items-center rounded-full text-white ring-2 ring-[var(--card)]">
          <CheckIcon className="size-2.5" strokeWidth={3} />
        </span>
      )}
    </span>
  )
}

/** Spent (solid), fixed charges still to come (hatched), the rest empty. */
function Bar({
  spent,
  coming,
  target,
  color,
}: {
  spent: number
  coming: number
  target: number
  color: string
}) {
  const max = Math.max(target, spent + coming)
  const pct = (n: number) => `${(n / max) * 100}%`
  return (
    <span className="bg-muted relative flex h-2 overflow-hidden rounded-full">
      <span className="h-full" style={{ width: pct(spent), backgroundColor: color }} />
      <span
        className="h-full opacity-70"
        style={{ width: pct(coming), color, backgroundImage: HATCH }}
      />
    </span>
  )
}

function Row({
  line,
  children,
  amount,
}: {
  line: Line
  children?: React.ReactNode
  amount?: React.ReactNode
}) {
  return (
    <li className="bg-card rounded-card flex items-center gap-2.5 p-3 shadow-[var(--glass-edge),var(--glass-shadow-md)]">
      <CategoryIcon icon={line.icon} color={line.color} />
      <span className="min-w-0 flex-1 space-y-1.5">
        <span className="flex items-baseline justify-between gap-2 text-sm">
          <span className="truncate font-medium">{line.name}</span>
          <span className="text-muted-foreground shrink-0 tabular-nums">
            {amount ?? (
              <>
                <b className="text-foreground font-semibold">{eur(line.spent)}</b> / {eur(line.target)}
              </>
            )}
          </span>
        </span>
        {children}
      </span>
    </li>
  )
}

function Page({ children, summary }: { children: React.ReactNode; summary: React.ReactNode }) {
  return (
    <div className="bg-background text-foreground mx-auto min-h-screen max-w-xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Budget</h1>
        <span className="glass-card rounded-full px-3 py-1.5 text-sm font-medium">Décembre</span>
      </div>
      {summary}
      {children}
    </div>
  )
}

function Summary({ children }: { children?: React.ReactNode }) {
  const target = sum(LINES.map((l) => l.target))
  const spent = sum(LINES.map((l) => l.spent))
  return (
    <AnswerFigure icon={<TargetIcon />} label="Reste à dépenser" value={eur(target - spent)} tone="good">
      {children}
    </AnswerFigure>
  )
}

const Title = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-muted-foreground px-1 text-sm font-medium">{children}</h2>
)

/** A · Every category line carries its own fixed charges. */
export const A_FixesDansLesLignes: StoryObj = {
  name: 'A · Dans chaque ligne',
  render: () => (
    <Page summary={<Summary />}>
      <Title>Dépenses prévues</Title>
      <ul className="space-y-2">
        {LINES.map((l) => (
          <Row key={l.name} line={l}>
            <Bar spent={l.spent} coming={toCome(l)} target={l.target} color={l.color} />
            {l.fixed.length > 0 && (
              <span className="flex items-center gap-1">
                {l.fixed.map((f) => (
                  <Mono key={f.name} f={f} color={l.color} />
                ))}
              </span>
            )}
          </Row>
        ))}
      </ul>
    </Page>
  ),
}

const SECTIONS = [
  { label: 'Abonnements', color: 'var(--chart-7)' },
  { label: 'Charges fixes', color: 'var(--chart-1)' },
]

/** B · One « Chaque mois » line fed by Abonnements, then the free budgets. */
export const B_UneLigneChaqueMois: StoryObj = {
  name: 'B · Une ligne « Chaque mois »',
  render: () => {
    const all = LINES.flatMap((l) => l.fixed.map((f) => ({ f, color: l.color })))
    const total = sum(all.map((x) => x.f.euros))
    const paid = sum(all.filter((x) => x.f.paid).map((x) => x.f.euros))
    const free = LINES.filter((l) => l.average > 0).map((l) => ({
      ...l,
      target: l.target - fixedOf(l),
      spent: l.spent - sum(l.fixed.filter((f) => f.paid).map((f) => f.euros)),
      fixed: [],
    }))
    return (
      <Page summary={<Summary />}>
        <Title>Dépenses prévues</Title>
        <div className="bg-card rounded-card space-y-3 p-3 shadow-[var(--glass-edge),var(--glass-shadow-md)]">
          <div className="flex items-center gap-2.5">
            <CategoryIcon icon="repeat" color="var(--chart-7)" />
            <span className="flex-1 text-sm font-medium">Chaque mois</span>
            <LockIcon aria-label="Suit Abonnements" className="text-muted-foreground size-3.5" />
            <span className="text-muted-foreground text-sm tabular-nums">
              <b className="text-foreground font-semibold">{eur(paid)}</b> / {eur(total)}
            </span>
            <ChevronRightIcon className="text-muted-foreground size-4" />
          </div>
          <span className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
            {all.map(({ f, color }) => (
              <span
                key={f.name}
                className="h-full"
                style={{
                  flex: f.euros,
                  minWidth: 3,
                  ...(f.paid
                    ? { backgroundColor: color }
                    : { color, backgroundImage: HATCH, opacity: 0.7 }),
                }}
              />
            ))}
          </span>
          <div className="flex flex-wrap gap-1.5">
            {all.map(({ f, color }) => (
              <span key={f.name} className="flex flex-col items-center gap-0.5">
                <Mono f={f} color={color} size="md" />
                <span className="text-muted-foreground text-[0.6rem] tabular-nums">
                  {f.paid ? eur(f.euros) : `le ${f.day}`}
                </span>
              </span>
            ))}
          </div>
        </div>
        <ul className="space-y-2">
          {free.map((l) => (
            <Row key={l.name} line={l}>
              <Bar spent={l.spent} coming={0} target={l.target} color={l.color} />
            </Row>
          ))}
        </ul>
      </Page>
    )
  },
}

/** C · The month's money split first: fixed, budgets, savings. */
export const C_FixesDabord: StoryObj = {
  name: 'C · Les fixes d’abord',
  render: () => {
    const income = 2100
    const fixed = sum(LINES.map(fixedOf))
    const budgets = sum(LINES.map((l) => l.target)) - fixed
    const save = income - fixed - budgets
    const parts = [
      { label: 'Fixes', euros: fixed, color: 'var(--chart-7)', icon: <RepeatIcon className="size-3.5" /> },
      { label: 'Budgets', euros: budgets, color: 'var(--chart-1)', icon: <TargetIcon className="size-3.5" /> },
      { label: 'Épargne', euros: save, color: 'var(--chart-delta-good)', icon: <SparklesIcon className="size-3.5" /> },
    ]
    const all = LINES.flatMap((l) => l.fixed.map((f) => ({ f, color: l.color })))
    const free = LINES.filter((l) => l.average > 0).map((l) => ({
      ...l,
      target: l.target - fixedOf(l),
      spent: l.spent - sum(l.fixed.filter((f) => f.paid).map((f) => f.euros)),
    }))
    return (
      <Page
        summary={
          <Summary>
            <span className="flex h-3 gap-0.5 overflow-hidden rounded-full">
              {parts.map((p) => (
                <span key={p.label} style={{ flex: p.euros, backgroundColor: p.color }} />
              ))}
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
              {parts.map((p) => (
                <span key={p.label} className="inline-flex items-center gap-1.5">
                  <span className="grid size-5 place-items-center rounded-full text-white" style={{ backgroundColor: p.color }}>
                    {p.icon}
                  </span>
                  <b className="tabular-nums">{eur(p.euros)}</b>
                </span>
              ))}
            </span>
          </Summary>
        }
      >
        <div className="glass-card rounded-card flex items-center gap-2 p-3">
          <RepeatIcon className="size-4" style={{ color: 'var(--chart-7)' }} />
          <span className="flex flex-1 gap-1 overflow-hidden">
            {all.map(({ f, color }) => (
              <span key={f.name} className="rounded-full ring-2 ring-[var(--card)]">
                <Mono f={f} color={color} size="md" />
              </span>
            ))}
          </span>
          <ChevronRightIcon className="text-muted-foreground size-4" />
        </div>
        <Title>Dépenses prévues</Title>
        <ul className="space-y-2">
          {free.map((l) => (
            <Row key={l.name} line={l}>
              <Bar spent={l.spent} coming={0} target={l.target} color={l.color} />
            </Row>
          ))}
        </ul>
      </Page>
    )
  },
}

/** Shared by all three: « Préparer le budget », targets pre-filled. */
export const Preparer: StoryObj = {
  name: 'Préparer le budget (commun)',
  render: () => (
    <div className="bg-background text-foreground mx-auto min-h-screen max-w-xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Préparer décembre</h1>
      <ul className="space-y-2">
        {LINES.map((l) => {
          const fx = fixedOf(l)
          const total = Math.max(fx + l.average, fx)
          return (
            <Row key={l.name} line={l} amount={<b className="text-foreground font-semibold">{eur(total)}</b>}>
              <span className="bg-muted flex h-2 overflow-hidden rounded-full">
                <span className="h-full opacity-70" style={{ flex: fx, color: l.color, backgroundImage: HATCH }} />
                <span className="h-full" style={{ flex: l.average, backgroundColor: l.color }} />
              </span>
              {l.fixed.length > 0 && (
                <span className="flex items-center gap-1">
                  {l.fixed.map((f) => (
                    <Mono key={f.name} f={{ ...f, paid: false }} color={l.color} />
                  ))}
                </span>
              )}
            </Row>
          )
        })}
      </ul>
      <button className="bg-primary text-primary-foreground w-full rounded-full py-3 font-medium">
        Tout garder
      </button>
    </div>
  ),
}

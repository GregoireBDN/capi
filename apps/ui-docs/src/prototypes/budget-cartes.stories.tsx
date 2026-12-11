import type { Meta, StoryObj } from '@storybook/react-vite'
import { CategoryIcon, cn } from '@capi/ui'
import { CheckIcon, ChevronRightIcon, ClockIcon } from 'lucide-react'
import type { ReactNode } from 'react'

/**
 * Prototypes (#999): the structure of a « Dépenses prévues » card once it
 * carries its subscriptions. Deleted by the PR that builds the owner's
 * choice (#351). Synthetic data.
 */
const meta: Meta = {
  title: 'Prototypes/Cartes du budget',
  parameters: { layout: 'fullscreen' },
}
export default meta

type Charge = { name: string; euros: number; paid: boolean; day: number }
type Line = {
  name: string
  icon: string
  color: string
  spent: number
  target: number
  charges: Charge[]
}

const LINES: Line[] = [
  {
    name: 'Abonnements',
    icon: 'repeat',
    color: 'var(--chart-7)',
    spent: 23,
    target: 45,
    charges: [
      { name: 'Netflix', euros: 15, paid: true, day: 3 },
      { name: 'Musicly', euros: 8, paid: false, day: 12 },
      { name: 'Spotify', euros: 12, paid: false, day: 20 },
    ],
  },
  {
    name: 'Télécom',
    icon: 'smartphone',
    color: 'var(--chart-1)',
    spent: 48,
    target: 50,
    charges: [
      { name: 'Free Mobile', euros: 20, paid: true, day: 4 },
      { name: 'Bouygues Telecom', euros: 28, paid: true, day: 8 },
    ],
  },
  {
    name: 'Loyer',
    icon: 'house',
    color: 'var(--chart-5)',
    spent: 475,
    target: 950,
    charges: [{ name: 'Foncia', euros: 475, paid: true, day: 1 }],
  },
  {
    name: 'Courses',
    icon: 'shopping-cart',
    color: 'var(--chart-2)',
    spent: 312,
    target: 500,
    charges: [],
  },
  {
    name: 'Sorties',
    icon: 'party-popper',
    color: 'var(--chart-4)',
    spent: 165,
    target: 120,
    charges: [],
  },
]

const eur = (n: number) => `${n.toLocaleString('fr-FR')} €`
const toCome = (l: Line) =>
  l.charges.filter((c) => !c.paid).reduce((s, c) => s + c.euros, 0)
const HATCH =
  'repeating-linear-gradient(135deg, currentColor 0 2px, transparent 2px 5px)'

function fillColor(l: Line) {
  if (l.spent > l.target) return 'var(--chart-over)'
  if (l.spent / l.target >= 0.9) return 'var(--chart-warning)'
  return 'var(--chart-1)'
}

function Bar({ line, thick }: { line: Line; thick?: boolean }) {
  const coming = toCome(line)
  const scale = Math.max(line.target, line.spent + coming)
  const fill = fillColor(line)
  return (
    <span
      className={cn(
        'relative flex overflow-hidden rounded-full',
        thick ? 'h-2.5' : 'h-2',
      )}
      style={{
        backgroundColor: `color-mix(in oklab, ${fill} 18%, transparent)`,
      }}
    >
      <span
        style={{
          width: `${(line.spent / scale) * 100}%`,
          backgroundColor: fill,
        }}
      />
      <span
        className="opacity-70"
        style={{
          width: `${(coming / scale) * 100}%`,
          color: fill,
          backgroundImage: HATCH,
        }}
      />
    </span>
  )
}

function Left({ line }: { line: Line }) {
  const left = line.target - line.spent
  return left >= 0 ? (
    <span className="tabular-nums">
      <b className="font-semibold">{eur(left)}</b>
      <span className="text-muted-foreground text-xs"> restants</span>
    </span>
  ) : (
    <span className="text-chart-warning tabular-nums">
      <b className="font-semibold">+{eur(-left)}</b>
      <span className="text-xs"> dépassés</span>
    </span>
  )
}

const Card = ({ children }: { children: ReactNode }) => (
  <li className="bg-card rounded-card list-none p-3.5 shadow-[var(--glass-edge),var(--glass-shadow-md)]">
    {children}
  </li>
)

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background text-foreground mx-auto min-h-screen max-w-xl space-y-3 p-4">
      <h2 className="text-base font-semibold">Dépenses prévues</h2>
      <ul className="space-y-2.5">{children}</ul>
    </div>
  )
}

function Head({ line, right }: { line: Line; right?: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5">
      <CategoryIcon icon={line.icon} color={line.color} size="sm" />
      <span className="min-w-0 flex-1 truncate font-medium">{line.name}</span>
      <span className="shrink-0 text-sm">{right ?? <Left line={line} />}</span>
    </span>
  )
}

/** A · The subscriptions as small rows inside the card, nothing else. */
export const A_Liste: StoryObj = {
  name: 'A · Liste dans la carte',
  render: () => (
    <Page>
      {LINES.map((l) => (
        <Card key={l.name}>
          <span className="block space-y-2.5">
            <Head line={l} />
            <Bar line={l} />
            {l.charges.length > 0 && (
              <span className="block space-y-1 pt-0.5">
                {l.charges.map((c) => (
                  <span
                    key={c.name}
                    className={cn(
                      'flex items-center gap-2 text-sm',
                      !c.paid && 'text-muted-foreground',
                    )}
                  >
                    {c.paid ? (
                      <CheckIcon
                        className="size-3.5 shrink-0"
                        style={{ color: l.color }}
                      />
                    ) : (
                      <ClockIcon className="size-3.5 shrink-0" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="shrink-0 tabular-nums">
                      {c.paid ? eur(c.euros) : `le ${c.day} · ${eur(c.euros)}`}
                    </span>
                  </span>
                ))}
              </span>
            )}
          </span>
        </Card>
      ))}
    </Page>
  ),
}

/** B · One line per card; its subscriptions summed up, the list a tap away. */
export const B_Compacte: StoryObj = {
  name: 'B · Une ligne, le détail au tap',
  render: () => (
    <Page>
      {LINES.map((l) => {
        const coming = l.charges.filter((c) => !c.paid)
        return (
          <Card key={l.name}>
            <span className="flex items-center gap-2">
              <span className="block min-w-0 flex-1 space-y-2">
                <Head line={l} />
                <Bar line={l} />
                {l.charges.length > 0 && (
                  <span className="text-muted-foreground flex items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1">
                      <CheckIcon
                        className="size-3"
                        style={{ color: l.color }}
                      />
                      {l.charges.length - coming.length} payés
                    </span>
                    {coming.length > 0 && (
                      <span className="inline-flex items-center gap-1">
                        <ClockIcon className="size-3" />
                        {coming.length} à venir · {eur(toCome(l))}
                      </span>
                    )}
                  </span>
                )}
              </span>
              <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
            </span>
          </Card>
        )
      })}
    </Page>
  ),
}

/** C · The amount first, the subscriptions as small tiles under the bar. */
export const C_Tuiles: StoryObj = {
  name: 'C · Le reste en grand, tuiles',
  render: () => (
    <Page>
      {LINES.map((l) => (
        <Card key={l.name}>
          <span className="block space-y-2.5">
            <span className="flex items-end gap-2.5">
              <CategoryIcon icon={l.icon} color={l.color} />
              <span className="min-w-0 flex-1">
                <span className="text-muted-foreground block truncate text-xs">
                  {l.name}
                </span>
                <span className="block text-xl leading-tight">
                  <Left line={l} />
                </span>
              </span>
              <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                sur {eur(l.target)}
              </span>
            </span>
            <Bar line={l} thick />
            {l.charges.length > 0 && (
              <span className="flex gap-1.5 overflow-x-auto">
                {l.charges.map((c) => (
                  <span
                    key={c.name}
                    className={cn(
                      'flex min-w-[5.5rem] shrink-0 flex-col rounded-xl px-2.5 py-1.5 text-xs',
                      !c.paid && 'border border-dashed',
                    )}
                    style={
                      c.paid
                        ? {
                            backgroundColor: `color-mix(in oklab, ${l.color} 14%, transparent)`,
                          }
                        : { borderColor: l.color }
                    }
                  >
                    <span className="max-w-[7rem] truncate font-medium">
                      {c.name}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {c.paid
                        ? `✓ ${eur(c.euros)}`
                        : `le ${c.day} · ${eur(c.euros)}`}
                    </span>
                  </span>
                ))}
              </span>
            )}
          </span>
        </Card>
      ))}
    </Page>
  ),
}

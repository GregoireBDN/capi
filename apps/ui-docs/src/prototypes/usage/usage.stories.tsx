import type { Meta, StoryObj } from '@storybook/react-vite'
import { ActivityIcon, ChevronLeftIcon } from 'lucide-react'
import { AnswerFigure, Meter } from '@capi/ui'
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

/** Each line reads as a sentence: the count, then what those people did. */
const FIRST_STEPS = [
  { count: 8, did: 'ont créé leur compte' },
  { count: 6, did: 'ont ajouté leurs chiffres' },
  { count: 5, did: 'ont vu leur tableau de bord' },
]

const RETURNS = [
  { count: 4, did: 'sont revenus la semaine suivante' },
  { count: 3, did: 'sont encore là un mois après' },
]

/** Openings per day over two weeks, for the counters-only version. */
const OPENINGS = [2, 3, 1, 0, 4, 3, 2, 2, 5, 3, 1, 2, 4, 3]

/**
 * The page's frame: its tile is the way back, a small « ‹ » on its corner
 * (`PageTile` with `back` in the web app).
 */
function Page({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background min-h-dvh px-4 py-5 md:px-8 md:py-7">
      <div className="space-y-5">
        <header className="flex items-center gap-3">
          <span className="bg-primary text-primary-foreground relative mr-1 grid size-12 shrink-0 place-items-center rounded-xl shadow-[0_8px_18px_-10px_var(--primary)] [&>svg]:size-6">
            <ActivityIcon />
            <span className="bg-card text-primary shadow-glass-sm absolute -bottom-1.5 -left-1.5 grid size-6 place-items-center rounded-full">
              <ChevronLeftIcon className="size-4" />
            </span>
          </span>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">
            Usage
          </h1>
        </header>
        {children}
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-1 pt-2 font-semibold">{children}</h2>
}

function Invited() {
  return <AnswerFigure label="Invités" value={<>{TOTAL}</>} size="page" />
}

function BarRow({ count, did }: { count: number; did: string }) {
  return (
    <li className="card-surface relative isolate flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2">
      <Meter
        variant="backdrop"
        value={count}
        max={TOTAL}
        color="var(--primary)"
        label={`${count} sur ${TOTAL} ${did}`}
      />
      <span className="relative w-6 text-xl font-bold tabular-nums">
        {count}
      </span>
      <span className="relative flex-1 font-medium">{did}</span>
    </li>
  )
}

/** A · sentences on bars: each line fills as far as people got. */
export const Barres: Story = {
  render: () => (
    <Page>
      <Invited />
      <SectionTitle>Leurs premiers pas</SectionTitle>
      <ul className="space-y-2">
        {FIRST_STEPS.map((step) => (
          <BarRow key={step.did} {...step} />
        ))}
      </ul>
      <SectionTitle>Et ensuite</SectionTitle>
      <ul className="space-y-2">
        {RETURNS.map((step) => (
          <BarRow key={step.did} {...step} />
        ))}
      </ul>
    </Page>
  ),
}

function DotRow({ count, did }: { count: number; did: string }) {
  return (
    <li className="space-y-2 px-3 py-2.5">
      <p className="font-medium">
        <span className="mr-2 text-xl font-bold tabular-nums">{count}</span>
        {did}
      </p>
      <span className="flex flex-wrap gap-1.5" aria-hidden>
        {Array.from({ length: TOTAL }, (_, index) => (
          <span
            key={index}
            className={cn(
              'size-4 rounded-full',
              index < count ? 'bg-primary' : 'bg-muted',
            )}
          />
        ))}
      </span>
    </li>
  )
}

/** B · sentences on dots: one dot per invited person, filled when done. */
export const Points: Story = {
  render: () => (
    <Page>
      <Invited />
      <SectionTitle>Leurs premiers pas</SectionTitle>
      <ul className="card-surface rounded-card p-1">
        {FIRST_STEPS.map((step) => (
          <DotRow key={step.did} {...step} />
        ))}
      </ul>
      <SectionTitle>Et ensuite</SectionTitle>
      <ul className="card-surface rounded-card p-1">
        {RETURNS.map((step) => (
          <DotRow key={step.did} {...step} />
        ))}
      </ul>
    </Page>
  ),
}

/**
 * The same page with anonymous counters only: each line counts events,
 * nothing links two days, so nobody can be said to come back.
 */
export const CompteursSeuls: Story = {
  render: () => (
    <Page>
      <Invited />
      <SectionTitle>Leurs premiers pas</SectionTitle>
      <ul className="space-y-2">
        {FIRST_STEPS.map((step) => (
          <BarRow key={step.did} {...step} />
        ))}
      </ul>
      <SectionTitle>Ouvertures de Capi, par jour</SectionTitle>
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

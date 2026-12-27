import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CheckIcon,
  FileUpIcon,
  LandmarkIcon,
  LineChartIcon,
  PiggyBankIcon,
  RefreshCwIcon,
  ShoppingBasketIcon,
  UsersIcon,
  WalletIcon,
} from 'lucide-react'
import {
  AnswerFigure,
  Button,
  IconDisc,
  ItemRow,
  Legend,
  RingFigure,
  SplitBar,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import type { ReactNode } from 'react'

/**
 * Prototype (#351), to choose only: the four screens of « Tes chiffres
 * d'abord », a new user's first minutes. Synthetic figures.
 */
const meta = {
  title: 'Prototypes/Premières minutes',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

function Screen({
  children,
  wide = false,
}: {
  children: ReactNode
  wide?: boolean
}) {
  return (
    <div className="bg-background flex min-h-dvh flex-col px-4 py-8 sm:justify-center">
      <div
        className={cn(
          'mx-auto flex w-full flex-1 flex-col gap-5 sm:flex-none',
          wide ? 'max-w-2xl' : 'max-w-md',
        )}
      >
        {children}
      </div>
    </div>
  )
}

function Title({ title, note }: { title: string; note?: string }) {
  return (
    <div className="space-y-1 text-center">
      <h1 className="font-heading text-2xl font-semibold tracking-tight text-balance">
        {title}
      </h1>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </div>
  )
}

function Way({ icon, label }: { icon: ReactNode; label: string }) {
  return (
    <button
      type="button"
      className="card-surface rounded-card flex min-h-28 w-full flex-col items-center justify-center gap-2 p-3 font-medium"
    >
      <IconDisc color="var(--primary)" tone="tint" size="lg">
        {icon}
      </IconDisc>
      {label}
    </button>
  )
}

/** 1. The only choice: where the operations come from. */
export const Choix: Story = {
  render: () => (
    <Screen wide>
      <Title title="Bienvenue, Léa" note="Regardons ton mois." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Way icon={<LandmarkIcon />} label="Relier ma banque" />
        <Way icon={<FileUpIcon />} label="Déposer un relevé" />
        <Way icon={<WalletIcon />} label="Taper mon solde" />
      </div>
      <Button
        variant="secondary"
        ghost
        size="lg"
        fullWidth
        className="mt-auto sm:mt-0"
      >
        Voir un exemple
      </Button>
    </Screen>
  ),
}

function Found({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="card-surface rounded-card flex min-h-14 items-center gap-3 px-3">
      <IconDisc
        color={done ? 'var(--chart-delta-good)' : 'var(--primary)'}
        tone="tint"
        size="md"
      >
        {done ? <CheckIcon /> : <RefreshCwIcon className="animate-spin" />}
      </IconDisc>
      <span className={cn('font-medium', !done && 'text-muted-foreground')}>
        {label}
      </span>
    </li>
  )
}

/** 2. Capi reads: what it finds shows up line by line. */
export const Lecture: Story = {
  render: () => (
    <Screen>
      <Title title="Capi lit 3 mois" />
      <div className="mx-auto">
        <RingFigure value={0.7} label="70 %" name="Lecture du relevé" />
      </div>
      <ul className="space-y-2">
        <Found done label="214 opérations" />
        <Found done label="9 catégories" />
        <Found done={false} label="Abonnements" />
      </ul>
    </Screen>
  ),
}

const PARTS = [
  { key: 'courses', label: 'Courses', value: 412, color: 'var(--chart-1)' },
  { key: 'loyer', label: 'Logement', value: 690, color: 'var(--chart-4)' },
  { key: 'sorties', label: 'Sorties', value: 310, color: 'var(--chart-7)' },
  { key: 'reste', label: 'Le reste', value: 430, color: 'var(--chart-3)' },
]

/** 3. The month told: one figure and three things found. */
export const Mois: Story = {
  render: () => (
    <Screen>
      <AnswerFigure label="Dépensé en novembre" value="1 842 €">
        <SplitBar parts={PARTS} size="lg" gap label="Dépenses par catégorie" />
        <Legend
          items={PARTS.map((part) => ({
            key: part.key,
            label: part.label,
            color: part.color,
          }))}
        />
      </AnswerFigure>
      <ul className="space-y-2">
        <li>
          <ItemRow
            variant="card"
            chevron="none"
            leading={
              <IconDisc color="var(--chart-1)" tone="tint">
                <ShoppingBasketIcon />
              </IconDisc>
            }
            title="Courses"
            subtitle="Le plus gros poste"
            amount="412 €"
          />
        </li>
        <li>
          <ItemRow
            variant="card"
            chevron="none"
            leading={
              <IconDisc color="var(--chart-7)" tone="tint">
                <RefreshCwIcon />
              </IconDisc>
            }
            title="6 abonnements"
            subtitle="Chaque mois"
            amount="87 €"
          />
        </li>
        <li>
          <ItemRow
            variant="card"
            chevron="none"
            leading={
              <IconDisc color="var(--chart-delta-good)" tone="tint">
                <PiggyBankIcon />
              </IconDisc>
            }
            title="Mis de côté"
            subtitle="En novembre"
            amount="230 €"
          />
        </li>
      </ul>
      <Button size="lg" fullWidth className="mt-auto sm:mt-0">
        Continuer
      </Button>
    </Screen>
  ),
}

function Need({
  icon,
  colour,
  label,
  on,
}: {
  icon: ReactNode
  colour: string
  label: string
  on: boolean
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      style={
        on
          ? {
              background: `color-mix(in oklab, ${colour} 30%, var(--card))`,
              boxShadow: `inset 0 0 0 2px ${colour}`,
            }
          : undefined
      }
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-full py-2 pr-4 pl-2.5 text-left text-sm font-medium',
        !on && 'card-surface text-muted-foreground',
      )}
    >
      <IconDisc color={colour} tone="tint" size="md">
        {icon}
      </IconDisc>
      <span className="min-w-0 flex-1 whitespace-nowrap">{label}</span>
      {on && (
        <span
          aria-hidden
          style={{ background: colour }}
          className="grid size-5 shrink-0 place-items-center rounded-full text-white [&_svg]:size-3"
        >
          <CheckIcon strokeWidth={3.5} />
        </span>
      )}
    </button>
  )
}

/** 4. The needs, after: ticked by what Capi found. */
export const Besoins: Story = {
  render: () => (
    <Screen>
      <Title title="On garde quoi ?" note="Capi a coché ce qu’il a trouvé." />
      <div className="space-y-2">
        <Need
          on
          colour="var(--chart-7)"
          icon={<RefreshCwIcon />}
          label="6 abonnements trouvés"
        />
        <Need
          on
          colour="var(--chart-1)"
          icon={<LineChartIcon />}
          label="Prévoir ma fin de mois"
        />
        <Need
          on
          colour="var(--chart-delta-good)"
          icon={<PiggyBankIcon />}
          label="Mettre de côté"
        />
        <Need
          on={false}
          colour="var(--chart-4)"
          icon={<UsersIcon />}
          label="Partager des dépenses"
        />
        <Need
          on={false}
          colour="var(--chart-3)"
          icon={<LineChartIcon />}
          label="Suivre mes placements"
        />
      </div>
      <Button size="lg" fullWidth className="mt-auto sm:mt-0">
        C’est parti
      </Button>
    </Screen>
  ),
}

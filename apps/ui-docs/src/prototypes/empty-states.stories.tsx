import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  HandCoinsIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
  WalletCardsIcon,
} from 'lucide-react'
import * as React from 'react'

import { Button } from '@capi/ui/components/button'
import { CategoryIcon } from '@capi/ui/components/category-icon'
import { cn } from '@capi/ui/lib/utils'

/**
 * Prototype (#351): three directions for the app's empty states, the
 * owner's ask of 2026-12-05 (« trop de lignes, ça donne pas envie de
 * cliquer »). Deleted by the PR that builds his choice.
 */

/* ----------------------------------------------------------------------------
 * Synthetic data: what the suggestions would offer.
 * ------------------------------------------------------------------------- */

const EXPENSES = [
  { icon: 'shopping-cart', color: 'var(--chart-3)', name: 'Courses', amount: '320 €', fill: 0.8 },
  { icon: 'utensils', color: 'var(--chart-2)', name: 'Restaurants', amount: '120 €', fill: 0.55 },
  { icon: 'train-front', color: 'var(--chart-1)', name: 'Transports', amount: '75 €', fill: 0.35 },
]

const INCOMES = [
  { icon: 'briefcase', color: 'var(--chart-6)', name: 'Salaire', amount: '2 100 €', fill: 1 },
  { icon: 'hand-coins', color: 'var(--chart-4)', name: 'Aides', amount: '180 €', fill: 0.4 },
]

/* ----------------------------------------------------------------------------
 * Frame
 * ------------------------------------------------------------------------- */

function Phone({ children }: { children: React.ReactNode }) {
  return (
    <div
      data-app-root
      className="bg-background text-foreground w-[390px] space-y-5 p-4 pb-8"
    >
      {children}
    </div>
  )
}

function Screen({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2">
      <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {subtitle}
      </p>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function CardShell({
  title,
  link,
  children,
}: {
  title?: string
  link?: string
  children: React.ReactNode
}) {
  return (
    <div className="glass-card rounded-card space-y-3 p-4">
      {title && (
        <div className="flex items-baseline justify-between">
          <span className="text-base font-semibold">{title}</span>
          {link && <span className="text-muted-foreground text-sm">{link} ›</span>}
        </div>
      )}
      {children}
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * A · Aperçu fantôme: a faded preview of the filled screen, one line, one
 * button.
 * ------------------------------------------------------------------------- */

function GhostRows({ rows }: { rows: typeof EXPENSES }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none space-y-3 opacity-35 [mask-image:linear-gradient(to_bottom,black_40%,transparent)]"
    >
      {rows.map((row) => (
        <div key={row.name} className="flex items-center gap-2">
          <CategoryIcon icon={row.icon} color={row.color} />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="font-medium">{row.name}</span>
              <span className="font-semibold">{row.amount}</span>
            </div>
            <div className="bg-muted h-1.5 rounded-full">
              <div
                className="h-full rounded-full"
                style={{ width: `${row.fill * 100}%`, background: row.color }}
              />
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}

function GhostEmpty({
  rows,
  line,
  action,
  actionIcon = <SparklesIcon />,
}: {
  rows: typeof EXPENSES
  line: string
  action: string
  actionIcon?: React.ReactNode
}) {
  return (
    <div className="space-y-4">
      <GhostRows rows={rows} />
      <p className="text-center font-semibold">{line}</p>
      <Button fullWidth size="lg" iconStart={actionIcon}>
        {action}
      </Button>
    </div>
  )
}

function DirectionA() {
  return (
    <Phone>
      <Screen subtitle="A · Aperçu fantôme" title="Budget">
        <CardShell>
          <GhostEmpty
            rows={EXPENSES}
            line="Pas encore de budget"
            action="Proposer mes budgets"
          />
          <p className="text-center">
            <Button ghost size="sm" iconStart={<PlusIcon />}>
              À la main
            </Button>
          </p>
        </CardShell>
      </Screen>
      <Screen title="Revenus prévus">
        <CardShell>
          <GhostEmpty
            rows={INCOMES}
            line="Pas encore de revenu"
            action="Préparer mes revenus"
          />
        </CardShell>
      </Screen>
      <Screen title="Accueil">
        <CardShell title="Budgets suivis" link="Budget">
          <GhostEmpty
            rows={EXPENSES.slice(0, 2)}
            line="Aucun budget suivi"
            action="Choisir"
            actionIcon={<PlusIcon />}
          />
        </CardShell>
      </Screen>
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * B · Grande pastille: a big tinted disc, a few words, one big button.
 * ------------------------------------------------------------------------- */

function Disc({
  icon,
  color,
  small = false,
}: {
  icon: React.ReactNode
  color: string
  small?: boolean
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'mx-auto flex items-center justify-center rounded-full',
        small ? 'size-14 [&_svg]:size-7' : 'size-20 [&_svg]:size-10',
      )}
      style={{
        color: `color-mix(in oklab, ${color} 85%, var(--foreground))`,
        background: `radial-gradient(circle at 30% 25%, color-mix(in srgb, ${color} 28%, transparent), color-mix(in srgb, ${color} 12%, transparent))`,
        boxShadow: `0 0.4rem 1.2rem color-mix(in srgb, ${color} 25%, transparent)`,
      }}
    >
      {icon}
    </span>
  )
}

function BigDisc({
  icon,
  color,
  line,
  action,
  second,
  small,
}: {
  icon: React.ReactNode
  color: string
  line: string
  action: string
  second?: string
  small?: boolean
}) {
  return (
    <div className="flex flex-col items-center gap-3 py-3 text-center">
      <Disc icon={icon} color={color} small={small} />
      <p className="text-base font-semibold">{line}</p>
      <Button size="lg" iconStart={<SparklesIcon />}>
        {action}
      </Button>
      {second && (
        <Button ghost size="sm" iconStart={<PlusIcon />}>
          {second}
        </Button>
      )}
    </div>
  )
}

function DirectionB() {
  return (
    <Phone>
      <Screen subtitle="B · Grande pastille" title="Budget">
        <CardShell>
          <BigDisc
            icon={<TargetIcon />}
            color="var(--primary)"
            line="Pas encore de budget"
            action="Proposer mes budgets"
            second="À la main"
          />
        </CardShell>
      </Screen>
      <Screen title="Revenus prévus">
        <CardShell>
          <BigDisc
            icon={<HandCoinsIcon />}
            color="var(--chart-6)"
            line="Pas encore de revenu"
            action="Préparer mes revenus"
          />
        </CardShell>
      </Screen>
      <Screen title="Accueil">
        <CardShell title="Budgets suivis" link="Budget">
          <BigDisc
            small
            icon={<WalletCardsIcon />}
            color="var(--chart-4)"
            line="Aucun budget suivi"
            action="Choisir"
          />
        </CardShell>
      </Screen>
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * C · Prêts à ajouter: the suggestions themselves, one tap each, the empty
 * state becomes the action.
 * ------------------------------------------------------------------------- */

function ReadyRows({
  rows,
  line,
  all,
}: {
  rows: typeof EXPENSES
  line: string
  all: string
}) {
  return (
    <div className="space-y-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <SparklesIcon aria-hidden className="text-primary size-4" />
        {line}
      </p>
      <ul className="space-y-2">
        {rows.map((row) => (
          <li
            key={row.name}
            className="bg-muted/50 flex items-center gap-2 rounded-xl py-1.5 pr-1.5 pl-2"
          >
            <CategoryIcon icon={row.icon} color={row.color} />
            <span className="min-w-0 flex-1 truncate text-sm font-medium">
              {row.name}
            </span>
            <span className="text-sm font-semibold tabular-nums">
              {row.amount}
            </span>
            <Button
              size="lg"
              iconOnly
              pill
              outline
              aria-label={`Ajouter ${row.name}`}
              iconStart={<PlusIcon />}
            />
          </li>
        ))}
      </ul>
      <Button fullWidth size="lg">
        {all}
      </Button>
    </div>
  )
}

function DirectionC() {
  return (
    <Phone>
      <Screen subtitle="C · Prêts à ajouter" title="Budget">
        <CardShell>
          <ReadyRows
            rows={EXPENSES}
            line="D’après vos 3 derniers mois"
            all="Tout ajouter"
          />
        </CardShell>
      </Screen>
      <Screen title="Revenus prévus">
        <CardShell>
          <ReadyRows
            rows={INCOMES}
            line="D’après vos 3 derniers mois"
            all="Tout ajouter"
          />
        </CardShell>
      </Screen>
      <Screen title="Accueil">
        <CardShell title="Budgets suivis" link="Budget">
          <ReadyRows
            rows={EXPENSES.slice(0, 2)}
            line="À suivre ce mois-ci ?"
            all="Suivre les deux"
          />
        </CardShell>
      </Screen>
    </Phone>
  )
}

/* ----------------------------------------------------------------------------
 * Today, for comparison.
 * ------------------------------------------------------------------------- */

const meta = {
  title: 'Prototypes/États vides',
  parameters: { layout: 'fullscreen' },
} satisfies Meta

export default meta
type Story = StoryObj<typeof meta>

export const A: Story = { render: () => <DirectionA /> }
export const B: Story = { render: () => <DirectionB /> }
export const C: Story = { render: () => <DirectionC /> }

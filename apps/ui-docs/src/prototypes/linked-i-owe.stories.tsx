import {
  Badge,
  Button,
  CategoryIcon,
  ItemList,
  ItemListGroup,
  ItemListRow,
  cn,
} from '@capi/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import {
  CheckIcon,
  Link2Icon,
  MessageCircleIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

/*
 * Prototypes (#705), to choose only: Alex noted « Sam a payé pour moi »; on
 * Sam's side the item lands in « On me doit », and needs Sam's own expense.
 * Three ways to land it. Deleted by the PR that builds the choice.
 */

const meta: Meta = {
  title: 'Prototypes/705 · Ce que je dois, chez l’ami',
  parameters: { layout: 'fullscreen' },
}
export default meta

function Phone({ children }: { children: ReactNode }) {
  return (
    <div className="bg-background w-[390px] shrink-0 space-y-4 p-4">
      {children}
    </div>
  )
}

function SheetHead({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="glass-chrome -mx-4 -mt-4 mb-2 flex items-center gap-3 px-4 py-3">
      <span className="flex size-9 items-center justify-center rounded-full">
        <XIcon className="size-5" />
      </span>
      <div className="min-w-0 flex-1 text-center">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-muted-foreground text-xs">{sub}</p>
      </div>
      <span className="size-9" />
    </div>
  )
}

function Progress() {
  return (
    <div className="space-y-1">
      <div className="bg-muted flex h-2 overflow-hidden rounded-full" />
      <p className="flex justify-between text-xs tabular-nums">
        <span>0,00 € reçus sur 12,00 €</span>
        <span className="text-warning-foreground dark:text-warning">
          reste 12,00 €
        </span>
      </p>
    </div>
  )
}

function PersonList({ row }: { row: ReactNode }) {
  return (
    <>
      <h1 className="text-2xl font-semibold">Alex</h1>
      <div className="glass-card rounded-2xl p-4">
        <p className="text-muted-foreground text-xs">Alex vous doit</p>
        <p className="text-3xl font-semibold tabular-nums">29,90 €</p>
      </div>
      <ItemList>
        <ItemListGroup title="Il vous doit">
          <ItemListRow
            icon={<CategoryIcon icon="utensils" color="#d97706" />}
            iconClassName="bg-transparent"
            title="Brasserie du Marché"
            subtitle="21 nov."
            value="17,90 €"
          />
          {row}
        </ItemListGroup>
      </ItemList>
    </>
  )
}

const expenses = [
  { label: 'Pathé Wepler', date: '28 nov.', cents: '24,00 €', best: true },
  { label: 'Monop’ Clichy', date: '28 nov.', cents: '13,40 €' },
  { label: 'Uber', date: '27 nov.', cents: '18,20 €' },
]

function ExpenseRow({
  label,
  date,
  cents,
  selected,
}: {
  label: string
  date: string
  cents: string
  selected?: boolean
}) {
  return (
    <div
      className={cn(
        'flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm',
        selected ? 'glass-card ring-primary ring-2' : 'glass-card',
      )}
    >
      <CategoryIcon icon="film" color="#7c3aed" size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{label}</span>
        <span className="text-muted-foreground block text-xs">{date}</span>
      </span>
      <span className="tabular-nums">{cents}</span>
      {selected && <CheckIcon className="text-primary size-4" />}
    </div>
  )
}

const newTitle = (
  <span className="flex items-center gap-2">
    Ciné du samedi <Badge>Nouveau</Badge>
  </span>
)

const Answer = ({ agreeLabel = 'D’accord' }: { agreeLabel?: string }) => (
  <div className="grid grid-cols-2 gap-2">
    <Button variant="secondary" iconStart={<MessageCircleIcon />}>
      Contester
    </Button>
    <Button iconStart={<CheckIcon />}>{agreeLabel}</Button>
  </div>
)

/** A · À relier: D'accord at once, the expense later, from the row. */
export const AARelier: StoryObj = {
  name: 'A · À relier',
  render: () => (
    <div className="flex gap-6">
      <Phone>
        <PersonList
          row={
            <ItemListRow
              icon={<CategoryIcon icon="film" color="#7c3aed" />}
              iconClassName="bg-transparent"
              title={newTitle}
              subtitle={
                <span className="inline-flex items-center gap-1">
                  28 nov. · Alex
                  <Link2Icon className="text-warning-foreground dark:text-warning ml-1 size-3.5" />
                  <span className="text-warning-foreground dark:text-warning">
                    à relier
                  </span>
                </span>
              }
              value="12,00 €"
            />
          }
        />
      </Phone>
      <Phone>
        <SheetHead title="Ciné du samedi" sub="Alex vous doit 12,00 €" />
        <p className="text-sm">Noté par Alex le 28 nov.</p>
        <Progress />
        <Answer />
        <Button
          variant="secondary"
          className="w-full"
          iconStart={<Link2Icon />}
        >
          Relier à ma dépense
        </Button>
      </Phone>
    </div>
  ),
}

/** B · Choisir en acceptant: D'accord is picking the expense. */
export const BChoisir: StoryObj = {
  name: 'B · Choisir en acceptant',
  render: () => (
    <div className="flex gap-6">
      <Phone>
        <PersonList
          row={
            <ItemListRow
              icon={<CategoryIcon icon="film" color="#7c3aed" />}
              iconClassName="bg-transparent"
              title={newTitle}
              subtitle="28 nov. · Alex"
              value="12,00 €"
            />
          }
        />
      </Phone>
      <Phone>
        <SheetHead title="Ciné du samedi" sub="Alex vous doit 12,00 €" />
        <p className="text-sm">Noté par Alex le 28 nov.</p>
        <p className="text-muted-foreground text-xs font-medium">
          Votre dépense
        </p>
        <div className="space-y-2">
          {expenses.map((e) => (
            <ExpenseRow key={e.label} {...e} selected={e.best} />
          ))}
          <Button ghost variant="secondary" iconStart={<SearchIcon />}>
            Une autre
          </Button>
        </div>
        <Answer />
      </Phone>
    </div>
  ),
}

/** C · Capi trouve: one guess, D'accord links it. */
export const CCapiTrouve: StoryObj = {
  name: 'C · Capi trouve',
  render: () => (
    <div className="flex gap-6">
      <Phone>
        <PersonList
          row={
            <ItemListRow
              icon={<CategoryIcon icon="film" color="#7c3aed" />}
              iconClassName="bg-transparent"
              title={newTitle}
              subtitle="28 nov. · Alex"
              value="12,00 €"
            />
          }
        />
      </Phone>
      <Phone>
        <SheetHead title="Ciné du samedi" sub="Alex vous doit 12,00 €" />
        <p className="text-sm">Noté par Alex le 28 nov.</p>
        <div className="space-y-2">
          <p className="text-muted-foreground flex items-center gap-1 text-xs font-medium">
            <SparklesIcon className="size-3.5" /> Votre dépense ?
          </p>
          <ExpenseRow {...expenses[0]} selected />
          <Button ghost variant="secondary" className="w-full">
            Une autre
          </Button>
        </div>
        <Answer />
      </Phone>
    </div>
  ),
}

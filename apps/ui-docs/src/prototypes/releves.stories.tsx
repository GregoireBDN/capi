import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Card, CardContent, cn } from '@capi/ui'
import {
  CheckIcon,
  ChevronDownIcon,
  EllipsisIcon,
  FileUpIcon,
  InfoIcon,
  LandmarkIcon,
  PiggyBankIcon,
  PlusIcon,
  RotateCcwIcon,
  UsersIcon,
} from 'lucide-react'

/**
 * #540: three directions for a lighter Relevés page, for the owner to
 * choose. Synthetic data only. Deleted by the PR that builds the choice.
 */
const meta: Meta = {
  title: 'Prototypes/Relevés (#540)',
  parameters: { layout: 'fullscreen' },
}
export default meta
type Story = StoryObj

type Cell = 'full' | 'partial' | 'gap'

const MONTHS = ['D', 'J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N']
const MONTH_NAMES = [
  'déc.',
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
]

interface Account {
  name: string
  bank: string
  icon: typeof LandmarkIcon
  last: string
  cells: Cell[]
  pending?: boolean
  imports: { period: string; added: number; when: string }[]
}

const f = 'full' as const
const p = 'partial' as const
const g = 'gap' as const

const ACCOUNTS: Account[] = [
  {
    name: 'Compte courant',
    bank: 'CIC',
    icon: LandmarkIcon,
    last: '27 nov.',
    cells: [f, f, f, f, f, f, g, f, f, f, f, p],
    imports: [
      { period: 'oct. → 25 nov.', added: 64, when: '27 nov.' },
      { period: 'juil. → sept.', added: 118, when: '2 oct.' },
      { period: 'déc. → mai', added: 231, when: '3 juin' },
    ],
  },
  {
    name: 'Livret A',
    bank: 'CIC',
    icon: PiggyBankIcon,
    last: '2 oct.',
    cells: [f, f, f, f, f, f, f, f, f, f, g, g],
    imports: [{ period: 'déc. → sept.', added: 14, when: '2 oct.' }],
  },
  {
    name: 'Compte joint',
    bank: 'Banque B',
    icon: UsersIcon,
    last: '14 nov.',
    cells: [g, g, g, f, f, f, f, f, f, f, f, p],
    pending: true,
    imports: [{ period: 'mars → 12 nov.', added: 187, when: '14 nov.' }],
  },
]

/** The app's 22px root, a phone or a computer frame. */
function Frame({
  width,
  children,
}: {
  width: number
  children: React.ReactNode
}) {
  return (
    <div
      data-glass-frame
      className="bg-background text-foreground min-h-screen"
      style={{ width }}
    >
      <div
        className={cn(
          'mx-auto space-y-4 px-4 py-5',
          width > 700 && 'max-w-3xl px-8 py-8',
        )}
      >
        {children}
      </div>
    </div>
  )
}

function Title({ withInfo = true }: { withInfo?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <h1 className="text-2xl font-semibold tracking-tight">Relevés</h1>
      {withInfo && (
        <button
          type="button"
          aria-label="Comment ça marche"
          className="text-muted-foreground touch-hitbox inline-flex size-6 items-center justify-center rounded-full"
        >
          <InfoIcon className="size-4" />
        </button>
      )}
    </div>
  )
}

function AccountChip({ name, bank }: { name: string; bank: string }) {
  return (
    <span className="glass-field inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-sm">
      <LandmarkIcon className="text-muted-foreground size-3.5" />
      <span className="font-medium">{name}</span>
      <span className="text-muted-foreground">· {bank}</span>
      <ChevronDownIcon className="text-muted-foreground size-3.5" />
    </span>
  )
}

const CELL_CLASS: Record<Cell, string> = {
  full: 'bg-success',
  partial: 'bg-success/40',
  gap: 'border-destructive/60 border border-dashed bg-transparent',
}

/** Twelve months, one bar each: full, partial or missing. */
function MonthStrip({
  cells,
  labels = true,
}: {
  cells: Cell[]
  labels?: boolean
}) {
  return (
    <div className="grid grid-cols-12 gap-1">
      {cells.map((cell, i) => (
        <div key={i} className="flex flex-col items-center gap-0.5">
          <div className={cn('h-4 w-full rounded-sm', CELL_CLASS[cell])} />
          {labels && (
            <span className="text-muted-foreground text-[0.55rem] leading-none">
              {MONTHS[i]}
            </span>
          )}
        </div>
      ))}
    </div>
  )
}

function gapCount(cells: Cell[]) {
  return cells.filter((c) => c === 'gap').length
}

function Dropzone({ desktop }: { desktop: boolean }) {
  return (
    <div className="glass-card rounded-card flex flex-col items-center gap-3 border-2 border-dashed px-4 py-6 text-center">
      <div className="bg-primary/10 text-primary flex size-12 items-center justify-center rounded-full">
        <FileUpIcon className="size-6" />
      </div>
      <p className="font-semibold">
        Importer un relevé
        {desktop && (
          <span className="text-muted-foreground font-normal">
            {' '}
            ou le déposer ici
          </span>
        )}
      </p>
      <AccountChip name="Compte courant" bank="CIC" />
    </div>
  )
}

/* ------------------------------------------------------------------ A */

function AccountCard({ account }: { account: Account }) {
  const Icon = account.icon
  const gaps = gapCount(account.cells)
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
            <Icon className="size-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{account.name}</p>
            <p className="text-muted-foreground text-xs">
              <CheckIcon className="text-success inline size-3" />{' '}
              {account.last}
              {gaps > 0 && (
                <span className="text-destructive">
                  {' '}
                  · {gaps} mois manquant{gaps > 1 ? 's' : ''}
                </span>
              )}
            </p>
          </div>
          <Button
            size="sm"
            iconOnly
            variant="secondary"
            ghost
            aria-label="Plus"
          >
            <EllipsisIcon />
          </Button>
        </div>
        <MonthStrip cells={account.cells} />
        {account.pending && (
          <div className="bg-warning/15 rounded-control flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-sm">
            <span className="font-medium">En attente</span>
            <Button size="sm" variant="secondary" outline>
              Reprendre
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function MenuSheet({ account }: { account: Account }) {
  return (
    <div className="glass-panel rounded-card space-y-2 p-3">
      <p className="text-muted-foreground px-1 text-xs font-medium">
        {account.name} · imports
      </p>
      {account.imports.map((item, i) => (
        <div
          key={i}
          className="bg-muted/40 rounded-control flex items-center gap-2 py-1 pr-1 pl-3"
        >
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{item.period}</p>
            <p className="text-muted-foreground text-xs">
              +{item.added} · {item.when}
            </p>
          </div>
          <Button size="sm" variant="danger" ghost>
            <RotateCcwIcon />
            Annuler
          </Button>
        </div>
      ))}
    </div>
  )
}

function DirectionA({ desktop }: { desktop: boolean }) {
  return (
    <>
      <Title />
      <Dropzone desktop={desktop} />
      <div
        className={cn(
          'space-y-3',
          desktop && 'grid grid-cols-2 items-start gap-3 space-y-0',
        )}
      >
        {ACCOUNTS.map((a) => (
          <AccountCard key={a.name} account={a} />
        ))}
        <div>
          <p className="text-muted-foreground mb-1 text-xs">
            ⋯ d’un compte, ouvert :
          </p>
          <MenuSheet account={ACCOUNTS[0]!} />
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ B */

function Grid({ desktop }: { desktop: boolean }) {
  const shown = desktop ? 12 : 6
  const from = 12 - shown
  return (
    <Card>
      <CardContent>
        <div className="space-y-2">
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: `repeat(${shown}, 1fr)` }}
          >
            {MONTH_NAMES.slice(from).map((m) => (
              <span
                key={m}
                className="text-muted-foreground text-center text-[0.6rem]"
              >
                {m}
              </span>
            ))}
          </div>
          {ACCOUNTS.map((a) => {
            const Icon = a.icon
            return (
              <div key={a.name} className="space-y-1">
                <p className="flex items-center gap-1.5 text-sm font-medium">
                  <Icon className="text-muted-foreground size-3.5 shrink-0" />
                  {a.name}
                </p>
                <div
                  className="grid gap-1"
                  style={{ gridTemplateColumns: `repeat(${shown}, 1fr)` }}
                >
                  {a.cells.slice(from).map((cell, i) => (
                    <div
                      key={i}
                      className={cn(
                        'flex h-8 items-center justify-center rounded-md',
                        CELL_CLASS[cell],
                        i === shown - 1 &&
                          a.name === 'Compte courant' &&
                          'ring-primary ring-2',
                      )}
                    >
                      {cell === 'full' && (
                        <CheckIcon className="text-success-foreground size-3.5" />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
        <div className="text-muted-foreground mt-2 flex flex-wrap justify-center gap-3 text-xs">
          <span className="flex items-center gap-1">
            <span className="bg-success size-3 rounded-sm" /> importé
          </span>
          <span className="flex items-center gap-1">
            <span className="bg-success/40 size-3 rounded-sm" /> en partie
          </span>
          <span className="flex items-center gap-1">
            <span className="border-destructive/60 size-3 rounded-sm border border-dashed" />{' '}
            manquant
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

function DirectionB({ desktop }: { desktop: boolean }) {
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <Title />
        <Button>
          <FileUpIcon />
          Importer
        </Button>
      </div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">Vers</span>
        <AccountChip name="Compte courant" bank="CIC" />
      </div>
      <Grid desktop={desktop} />
      <div className="bg-warning/15 rounded-card flex items-center justify-between gap-2 py-2 pr-2 pl-4 text-sm">
        <span className="font-medium">Compte joint · aperçu en attente</span>
        <Button size="sm" variant="secondary" outline>
          Reprendre
        </Button>
      </div>
      <div>
        <p className="text-muted-foreground mb-1 text-xs">
          Case nov. · Compte courant touchée :
        </p>
        <MenuSheet
          account={{
            ...ACCOUNTS[0]!,
            imports: ACCOUNTS[0]!.imports.slice(0, 1),
          }}
        />
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ C */

function DoorCard({ account }: { account: Account }) {
  const Icon = account.icon
  const gaps = gapCount(account.cells)
  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="bg-muted flex size-10 shrink-0 items-center justify-center rounded-full">
            <Icon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">{account.name}</p>
            <p className="text-muted-foreground text-xs">
              {account.bank} · {account.last}
              {gaps > 0 && (
                <span className="text-destructive">
                  {' '}
                  · {gaps} trou{gaps > 1 ? 's' : ''}
                </span>
              )}
            </p>
          </div>
          <Button iconOnly aria-label={`Importer dans ${account.name}`}>
            <PlusIcon />
          </Button>
        </div>
        <MonthStrip cells={account.cells} labels={false} />
        {account.pending && (
          <div className="bg-warning/15 rounded-control flex items-center justify-between gap-2 py-1 pr-1 pl-3 text-sm">
            <span className="font-medium">En attente</span>
            <Button size="sm" variant="secondary" outline>
              Reprendre
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function DirectionC({ desktop }: { desktop: boolean }) {
  return (
    <>
      <Title />
      <div
        className={cn(
          'space-y-3',
          desktop && 'grid grid-cols-2 items-start gap-3 space-y-0',
        )}
      >
        {ACCOUNTS.map((a) => (
          <DoorCard key={a.name} account={a} />
        ))}
        {desktop && (
          <div className="rounded-card text-muted-foreground flex items-center justify-center border-2 border-dashed p-6 text-sm">
            <FileUpIcon className="mr-2 size-4" />
            Déposez un fichier sur un compte
          </div>
        )}
      </div>
      <div className="text-muted-foreground flex justify-between px-1 text-[0.6rem]">
        <span>déc.</span>
        <span>nov.</span>
      </div>
    </>
  )
}

export const A_Telephone: Story = {
  name: 'A · Un bouton puis les comptes (téléphone)',
  render: () => (
    <Frame width={390}>
      <DirectionA desktop={false} />
    </Frame>
  ),
}
export const A_Ordinateur: Story = {
  name: 'A · Un bouton puis les comptes (ordinateur)',
  render: () => (
    <Frame width={1280}>
      <DirectionA desktop />
    </Frame>
  ),
}
export const B_Telephone: Story = {
  name: 'B · Grille des mois (téléphone)',
  render: () => (
    <Frame width={390}>
      <DirectionB desktop={false} />
    </Frame>
  ),
}
export const B_Ordinateur: Story = {
  name: 'B · Grille des mois (ordinateur)',
  render: () => (
    <Frame width={1280}>
      <DirectionB desktop />
    </Frame>
  ),
}
export const C_Telephone: Story = {
  name: 'C · Chaque compte son bouton (téléphone)',
  render: () => (
    <Frame width={390}>
      <DirectionC desktop={false} />
    </Frame>
  ),
}
export const C_Ordinateur: Story = {
  name: 'C · Chaque compte son bouton (ordinateur)',
  render: () => (
    <Frame width={1280}>
      <DirectionC desktop />
    </Frame>
  ),
}

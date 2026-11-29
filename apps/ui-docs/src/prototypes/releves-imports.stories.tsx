import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button, Card, CardContent, cn } from '@capi/ui'
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  FileTextIcon,
  FileUpIcon,
  HourglassIcon,
  InfoIcon,
  LandmarkIcon,
  PiggyBankIcon,
  RotateCcwIcon,
  UsersIcon,
} from 'lucide-react'

/**
 * #540: three directions for a lighter Relevés page, for the owner to
 * choose. Synthetic data only. Deleted by the PR that builds the choice.
 */
const meta: Meta = {
  title: 'Prototypes/Relevés imports (#540)',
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
          width > 700 && 'max-w-2xl px-8 py-8',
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
  gap: 'bg-destructive/15 border-destructive/70 border border-dashed',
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

function AccountHead({ account }: { account: Account }) {
  const Icon = account.icon
  return (
    <div className="flex items-center gap-3">
      <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
        <Icon className="size-4" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{account.name}</p>
        <p className="text-muted-foreground flex items-center gap-1 text-xs">
          {account.bank} ·
          <CheckIcon className="text-success-foreground size-3.5" />
          {account.last}
        </p>
      </div>
    </div>
  )
}

function Pending() {
  return (
    <div className="bg-warning/15 rounded-control flex items-center gap-2 py-1 pr-1 pl-3 text-sm">
      <HourglassIcon className="size-4" />
      <span className="flex-1 font-medium">En attente</span>
      <Button size="sm" variant="secondary" outline>
        Reprendre
      </Button>
    </div>
  )
}

function SheetMock({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <div>
      <p className="text-muted-foreground mb-1 text-xs">Touché, s’ouvre :</p>
      <div className="glass-panel rounded-t-card space-y-3 p-4">
        <div className="bg-muted mx-auto h-1 w-10 rounded-full" />
        <p className="font-semibold">{title}</p>
        {children}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ 1 */

function ImportRow({
  item,
}: {
  item: { period: string; added: number; when: string }
}) {
  return (
    <div className="flex items-center gap-2 py-1">
      <FileTextIcon className="text-muted-foreground size-4 shrink-0" />
      <span className="flex-1 text-sm font-medium">{item.period}</span>
      <span className="text-muted-foreground text-xs tabular-nums">
        +{item.added}
      </span>
      <Button size="sm" variant="danger" ghost>
        Annuler
      </Button>
    </div>
  )
}

function Direction1() {
  return (
    <>
      <Title />
      <Dropzone desktop={false} />
      {ACCOUNTS.map((a) => (
        <Card key={a.name}>
          <CardContent className="space-y-3">
            <AccountHead account={a} />
            <MonthStrip cells={a.cells} />
            <div className="divide-border divide-y">
              {a.imports.slice(0, 2).map((item, i) => (
                <ImportRow key={i} item={item} />
              ))}
            </div>
            {a.imports.length > 2 && (
              <button
                type="button"
                className="text-primary min-h-11 w-full text-sm font-medium"
              >
                Voir les {a.imports.length} relevés
              </button>
            )}
            {a.pending && <Pending />}
          </CardContent>
        </Card>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ 2 */

const TILE: Record<Cell, string> = {
  full: 'bg-success/80 text-success-foreground',
  partial: 'bg-success/30',
  gap: 'bg-destructive/10 text-destructive border-destructive/60 border border-dashed',
}

function MonthTiles({ cells, picked }: { cells: Cell[]; picked?: number }) {
  return (
    <div className="grid grid-cols-6 gap-1.5">
      {cells.map((cell, i) => (
        <button
          key={i}
          type="button"
          className={cn(
            'rounded-control flex h-11 items-center justify-center text-xs font-medium',
            TILE[cell],
            picked === i && 'ring-primary ring-2 ring-offset-2',
          )}
        >
          {MONTH_NAMES[i]}
        </button>
      ))}
    </div>
  )
}

function Direction2() {
  return (
    <>
      <Title />
      <Dropzone desktop={false} />
      {ACCOUNTS.map((a, k) => (
        <Card key={a.name}>
          <CardContent className="space-y-3">
            <AccountHead account={a} />
            <MonthTiles cells={a.cells} picked={k === 0 ? 10 : undefined} />
            {a.pending && <Pending />}
          </CardContent>
        </Card>
      ))}
      <SheetMock title="Octobre · Compte courant">
        <div className="bg-muted/40 rounded-control flex items-center gap-2 p-3">
          <FileTextIcon className="text-muted-foreground size-4" />
          <span className="flex-1 font-medium">oct. → 25 nov.</span>
          <span className="text-muted-foreground text-sm">+64</span>
        </div>
        <Button variant="danger" outline className="w-full">
          <RotateCcwIcon />
          Annuler cet import
        </Button>
      </SheetMock>
    </>
  )
}

/* ------------------------------------------------------------------ 3 */

function Direction3() {
  return (
    <>
      <Title />
      <Dropzone desktop={false} />
      <Card>
        <CardContent className="divide-border divide-y p-0">
          {ACCOUNTS.map((a) => {
            const Icon = a.icon
            return (
              <div key={a.name} className="flex items-center gap-3 px-4 py-3">
                <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-full">
                  <Icon className="size-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate font-medium">{a.name}</p>
                    <span className="text-muted-foreground shrink-0 text-xs">
                      {a.pending ? (
                        <HourglassIcon className="text-warning-foreground inline size-3.5" />
                      ) : (
                        <CheckIcon className="text-success-foreground inline size-3.5" />
                      )}{' '}
                      {a.last}
                    </span>
                  </div>
                  <MonthStrip cells={a.cells} labels={false} />
                </div>
                <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
              </div>
            )
          })}
        </CardContent>
      </Card>
      <SheetMock title="Compte courant">
        <MonthStrip cells={ACCOUNTS[0]!.cells} />
        {ACCOUNTS[0]!.imports.map((item, i) => (
          <ImportRow key={i} item={item} />
        ))}
      </SheetMock>
    </>
  )
}

const story = (
  name: string,
  width: number,
  D: () => React.ReactNode,
): Story => ({
  name,
  render: () => (
    <Frame width={width}>
      <D />
    </Frame>
  ),
})

export const P1_Telephone = story(
  '1 · Les derniers relevés (téléphone)',
  390,
  Direction1,
)
export const P1_Ordinateur = story(
  '1 · Les derniers relevés (ordinateur)',
  1280,
  Direction1,
)
export const P2_Telephone = story(
  '2 · Toucher un mois (téléphone)',
  390,
  Direction2,
)
export const P2_Ordinateur = story(
  '2 · Toucher un mois (ordinateur)',
  1280,
  Direction2,
)
export const P3_Telephone = story(
  '3 · Une ligne par compte (téléphone)',
  390,
  Direction3,
)
export const P3_Ordinateur = story(
  '3 · Une ligne par compte (ordinateur)',
  1280,
  Direction3,
)

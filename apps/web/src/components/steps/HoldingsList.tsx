import { AnswerFigure, Button, SearchField } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { StepTitle } from './parts'

/** One share, fund or coin of the list. */
export interface Holding {
  id: string
  /** What it is, in a disc of 40px. */
  badge: ReactNode
  name: string
  /** How many, under its name: « 5 × 612,40 € ». */
  detail?: string
  /** What they are worth, at the end of the row. */
  amount?: string
}

export interface HoldingsSearch {
  /** « Une action, un ETF… » */
  placeholder: string
  typed: string
  onType: (typed: string) => void
  /** What is typed finds, or the most common ones while nothing is. */
  found: readonly Holding[]
  /** The answer to what is typed is on its way. */
  waiting: boolean
  failed: boolean
  onPick: (id: string) => void
  /** The way out when it is not there: « L’ajouter à la main ». */
  otherwise?: { label: string; onSelect: () => void }
}

interface HoldingsListProps {
  /** « Tes titres »; a panel names itself. */
  title?: string
  note?: string
  /** In the title's place once something is there. */
  total?: { label: string; value: string } | null
  held: readonly Holding[]
  /** One already there, to correct it. */
  onOpen: (id: string) => void
  search: HoldingsSearch
  /** Left out in a panel, whose way back is at its top. */
  onBack?: () => void
  /** « Continuer », once something is there; left out with nothing after. */
  onDone?: () => void
  /** « Continuer » is at work. */
  busy?: boolean
}

/**
 * What is held, one after the other (#1955, the owner's « Un par un »,
 * 2027-01-01): the total, the search, and the ones already there, each
 * touched to correct it. While nothing is there, or while one types, what
 * the search finds takes their place. Knows nothing of shares or coins,
 * nor of the screen or the panel it is in.
 */
export function HoldingsList({
  title,
  note,
  total,
  held,
  onOpen,
  search,
  onBack,
  onDone,
  busy = false,
}: HoldingsListProps) {
  const searching = search.typed.trim() !== '' || held.length === 0
  return (
    <>
      {total ? (
        <AnswerFigure label={total.label} value={total.value} />
      ) : (
        title && <StepTitle title={title} note={note} />
      )}
      <div className="welcome-card">
        <SearchField
          aria-label={search.placeholder}
          placeholder={search.placeholder}
          autoComplete="off"
          enterKeyHint="search"
          value={search.typed}
          onValueChange={search.onType}
          className="h-[54px] rounded-[20px]"
        />
      </div>
      {searching ? (
        <Found search={search} />
      ) : (
        <ul className="card-surface rounded-card p-1.5">
          {held.map((one) => (
            <HoldingLine key={one.id} one={one} onSelect={onOpen}>
              {one.amount && (
                <span className="shrink-0 font-semibold tabular-nums">
                  {one.amount}
                </span>
              )}
            </HoldingLine>
          ))}
        </ul>
      )}
      <ListKeys
        onBack={onBack}
        onDone={onDone}
        busy={busy}
        empty={held.length === 0}
      />
    </>
  )
}

/** « Retour » and « Continuer », those the screen has. */
function ListKeys({
  onBack,
  onDone,
  busy,
  empty,
}: Pick<HoldingsListProps, 'onBack' | 'onDone'> & {
  busy: boolean
  empty: boolean
}) {
  if (!onBack && !onDone) return null
  return (
    <div className="mt-auto flex gap-2 *:flex-1 sm:mt-0">
      {onBack && (
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          disabled={busy}
          onClick={onBack}
        >
          Retour
        </Button>
      )}
      {onDone && (
        <Button
          size="lg"
          fullWidth
          disabled={empty}
          loading={busy}
          onClick={onDone}
        >
          Continuer
        </Button>
      )}
    </div>
  )
}

/** What the search finds, then the way to do without it. */
function Found({ search }: { search: HoldingsSearch }) {
  const { found, waiting, failed, otherwise } = search
  const typed = search.typed.trim() !== ''
  const said = failed
    ? 'Recherche impossible, réessaie'
    : found.length === 0 && !waiting
      ? 'Rien à ce nom'
      : null
  return (
    <div className="space-y-1.5">
      {!typed && found.length > 0 && (
        <h2 className="text-muted-foreground px-1 text-[15px] font-medium">
          Les plus courants
        </h2>
      )}
      <p aria-live="polite" className="text-center font-medium empty:hidden">
        {said}
      </p>
      {found.length > 0 && (
        <ul
          aria-busy={waiting}
          className="card-surface rounded-card p-1.5 transition-opacity aria-busy:opacity-70"
        >
          {found.map((one) => (
            <HoldingLine key={one.id} one={one} onSelect={search.onPick}>
              <span
                aria-hidden
                className="bg-primary/15 text-primary grid size-[32px] shrink-0 place-items-center rounded-full"
              >
                <PlusIcon className="size-[16px]" strokeWidth={2.5} />
              </span>
            </HoldingLine>
          ))}
        </ul>
      )}
      {otherwise && (
        <Button
          variant="secondary"
          ghost
          fullWidth
          onClick={otherwise.onSelect}
        >
          {otherwise.label}
        </Button>
      )}
    </div>
  )
}

function HoldingLine({
  one,
  onSelect,
  children,
}: {
  one: Holding
  onSelect: (id: string) => void
  /** At the end of the row. */
  children: ReactNode
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(one.id)}
        className="focus-visible:ring-ring/50 flex min-h-[54px] w-full min-w-0 items-center gap-3 rounded-[18px] px-2 py-1 text-left text-[17px] outline-none transition-transform duration-150 focus-visible:ring-[3px] active:scale-[0.98] motion-reduce:transition-none"
      >
        {one.badge}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 leading-tight font-semibold">
            {one.name}
          </span>
          {one.detail && (
            <span className="text-muted-foreground block text-[15px] tabular-nums">
              {one.detail}
            </span>
          )}
        </span>
        {children}
      </button>
    </li>
  )
}

import { Button, SearchField } from '@capi/ui'
import { PlusIcon } from 'lucide-react'
import type { ReactNode } from 'react'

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

/**
 * The search and what is held (#1955, the owner's « Un par un »,
 * 2027-01-01): each one already there is touched to correct it; while
 * nothing is there, or while one types, what the search finds takes their
 * place. Knows nothing of shares or coins, nor of the screen or the panel
 * it is in.
 */
export function HoldingsPicker({
  held,
  onOpen,
  search,
}: {
  held: readonly Holding[]
  onOpen: (id: string) => void
  search: HoldingsSearch
}) {
  const searching = search.typed.trim() !== '' || held.length === 0
  return (
    <>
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
            <HoldingRow key={one.id} one={one} onSelect={onOpen}>
              {one.amount && (
                <span className="shrink-0 font-semibold tabular-nums">
                  {one.amount}
                </span>
              )}
            </HoldingRow>
          ))}
        </ul>
      )}
    </>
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
            <HoldingRow key={one.id} one={one} onSelect={search.onPick}>
              <span
                aria-hidden
                className="bg-primary/15 text-primary grid size-[32px] shrink-0 place-items-center rounded-full"
              >
                <PlusIcon className="size-[16px]" strokeWidth={2.5} />
              </span>
            </HoldingRow>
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

function HoldingRow({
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

import { BY_HAND } from '@capi/shared/titles'
import { AnswerFigure, Button, SearchField } from '@capi/ui'
import { ChevronRightIcon, PencilIcon } from 'lucide-react'
import { memo, useEffect, useEffectEvent, useRef } from 'react'
import type { ReactNode } from 'react'
import { StepTitle } from './parts'

/** One share, fund or coin of the list. */
export interface Holding {
  id: string
  /** Its logo, 44px wide. */
  badge: ReactNode
  name: string
  /** Under its name: « AIR · Action », « 5 × 612,40 € ». */
  detail?: string
  /** What they are worth, at the end of the row. */
  amount?: string
}

export interface HoldingsSearch {
  /** « Nom, code ou ISIN » */
  placeholder: string
  typed: string
  onType: (typed: string) => void
  /** What is typed finds, or what is offered while nothing is. */
  found: readonly Holding[]
  /** Asks for the rest; absent at the end, and while it is on its way. */
  onMore?: () => void
  /** The answer to what is typed is on its way. */
  waiting: boolean
  failed: boolean
  onPick: (id: string) => void
}

interface HoldingsListProps {
  /** « Tes titres »; a panel names itself. */
  title?: string
  note?: string
  /** In the title's place once something is there. */
  total?: { label: string; value: string } | null
  held: readonly Holding[]
  /** One already there, to correct it. */
  onOpen?: (id: string) => void
  search: HoldingsSearch
  /** One the search does not know: « Ajouter à la main », always in sight. */
  onByHand?: () => void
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
 * touched to correct it, then what can be added, on and on. While one
 * types, what the search finds takes the place of both. Knows nothing of
 * shares or coins, nor of the screen or the panel it is in.
 */
export function HoldingsList({
  title,
  note,
  total,
  held,
  onOpen,
  search,
  onByHand,
  onBack,
  onDone,
  busy = false,
}: HoldingsListProps) {
  const searching = search.typed.trim() !== ''
  return (
    <>
      {total ? (
        <AnswerFigure label={total.label} value={total.value} />
      ) : (
        title && <StepTitle title={title} note={note} />
      )}
      <HoldingsSearchField search={search} />
      {!searching && held.length > 0 && (
        <ul className="card-surface rounded-card p-1.5">
          {held.map((one) => (
            <HoldingLine
              key={one.id}
              one={one}
              onSelect={(id) => onOpen?.(id)}
            />
          ))}
        </ul>
      )}
      <FoundHoldings search={search} besides={searching ? undefined : held} />
      <ListKeys
        onByHand={onByHand}
        onBack={onBack}
        onDone={onDone}
        busy={busy}
        empty={held.length === 0}
      />
    </>
  )
}

/** The field of the search, white on any page. */
export function HoldingsSearchField({ search }: { search: HoldingsSearch }) {
  return (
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
  )
}

/** « Ajouter à la main », for one the search does not know. */
export function ByHandKey({
  onSelect,
  disabled,
  className,
}: {
  onSelect: () => void
  disabled?: boolean
  className?: string
}) {
  return (
    <Button
      variant="secondary"
      size="lg"
      fullWidth
      iconStart={<PencilIcon />}
      disabled={disabled}
      className={className}
      onClick={onSelect}
    >
      {BY_HAND}
    </Button>
  )
}

/**
 * The keys the screen has, in sight however long the list is (the owner,
 * 2027-01-02: « le bouton pour enregistrer à la main toujours dispo »).
 */
function ListKeys({
  onByHand,
  onBack,
  onDone,
  busy,
  empty,
}: Pick<HoldingsListProps, 'onByHand' | 'onBack' | 'onDone'> & {
  busy: boolean
  empty: boolean
}) {
  if (!onByHand && !onBack && !onDone) return null
  return (
    <div className="sticky bottom-0 z-10 -mx-1 mt-auto space-y-2 bg-linear-to-t from-(--page-ring,var(--background)) from-85% to-transparent px-1 pt-5 pb-3 sm:mt-0">
      {onByHand && <ByHandKey disabled={busy} onSelect={onByHand} />}
      {(onBack || onDone) && (
        <div className="flex gap-2 *:flex-1">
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
      )}
    </div>
  )
}

/** What the search finds, on and on. */
export function FoundHoldings({
  search,
  besides = [],
}: {
  search: HoldingsSearch
  /** On the page already: not offered again. */
  besides?: readonly Holding[]
}) {
  const { waiting, failed } = search
  const there = new Set(besides.map(({ id }) => id))
  const found = search.found.filter(({ id }) => !there.has(id))
  const pick = useEffectEvent(search.onPick)
  // The same one each time: a row is drawn once, however long the list.
  const onSelect = useRef((id: string) => pick(id))
  const said = failed
    ? 'Recherche impossible, réessaie'
    : search.found.length === 0 && !waiting
      ? 'Rien à ce nom'
      : null
  return (
    <div className="relative">
      <p aria-live="polite" className="text-center font-medium empty:hidden">
        {said}
      </p>
      {found.length > 0 && (
        <ul
          aria-busy={waiting}
          className="card-surface rounded-card p-1.5 transition-opacity aria-busy:opacity-70"
        >
          {found.map((one) => (
            <HoldingLine key={one.id} one={one} onSelect={onSelect.current} />
          ))}
        </ul>
      )}
      <LoadAhead count={found.length} onMore={search.onMore} />
    </div>
  )
}

/**
 * Asks for the next page while the end of the list is still some thirty
 * rows away: a tall box over its last ones, that comes in sight first.
 */
function LoadAhead({
  count,
  onMore,
}: {
  count: number
  onMore: (() => void) | undefined
}) {
  const box = useRef<HTMLDivElement>(null)
  const more = useEffectEvent(() => onMore?.())
  const goesOn = onMore !== undefined
  useEffect(() => {
    const seen = box.current
    if (!goesOn || !seen || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) more()
    })
    observer.observe(seen)
    return () => observer.disconnect()
  }, [goesOn, count])
  return (
    <div
      ref={box}
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[2000px] max-h-full"
    />
  )
}

/** One row: what it is worth at its end, or that it opens. */
const HoldingLine = memo(function HoldingLine({
  one,
  onSelect,
}: {
  one: Holding
  onSelect: (id: string) => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(one.id)}
        className="focus-visible:ring-ring/50 flex min-h-[64px] w-full min-w-0 items-center gap-3 rounded-[18px] px-2 py-1 text-left text-[17px] outline-none transition-transform duration-150 focus-visible:ring-[3px] active:scale-[0.98] motion-reduce:transition-none"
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
        {one.amount ? (
          <span className="shrink-0 font-semibold tabular-nums">
            {one.amount}
          </span>
        ) : (
          <ChevronRightIcon
            aria-hidden
            className="text-muted-foreground size-[18px] shrink-0"
          />
        )}
      </button>
    </li>
  )
})

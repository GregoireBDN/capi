import type { PrivacyArt } from '@capi/shared/privacy-art'
import { cn } from '@capi/ui/lib/utils'
import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PosterArt } from './PosterArt'

/** One idea: a few big words, one breath under them, a drawing. */
export interface Poster {
  id: string
  /** Big, on the card, cut where its lines end. */
  title: string
  line: string
  art: PrivacyArt
}

/** How much of a card is in sight when its drawing moves. */
const IN_SIGHT = 0.55

/** Where the row of cards stands: the dot lit, the cards reached so far. */
function useCardRow(count: number) {
  const row = useRef<HTMLUListElement>(null)
  const [at, setAt] = useState(0)
  const [reached, setReached] = useState(0)
  const look = useCallback(() => {
    const list = row.current
    if (!list) return
    const most = list.scrollWidth - list.clientWidth
    // By share of the way: on a computer the last cards show together.
    setAt(most > 0 ? Math.round((list.scrollLeft / most) * (count - 1)) : 0)
    const edge = list.scrollLeft + list.clientWidth
    const cards = Array.from(list.children) as HTMLElement[]
    const inSight = cards.filter(
      (card) => card.offsetLeft + card.offsetWidth * IN_SIGHT <= edge,
    )
    setReached((before) => Math.max(before, inSight.length - 1))
  }, [count])
  useEffect(() => {
    look()
    window.addEventListener('resize', look)
    return () => window.removeEventListener('resize', look)
  }, [look])
  const turn = (by: 1 | -1) => {
    const list = row.current
    const card = list?.children[1] as HTMLElement | undefined
    if (!list || !card) return
    const first = list.children[0] as HTMLElement
    list.scrollBy({
      left: by * (card.offsetLeft - first.offsetLeft),
      behavior: 'smooth',
    })
  }
  return { row, at, reached, look, turn }
}

function Card({ card, seen }: { card: Poster; seen: boolean }) {
  return (
    <li
      className="@container relative flex h-[460px] w-[calc(100%-26px)] max-w-[326px] shrink-0 snap-start flex-col justify-end overflow-hidden rounded-[32px] px-[24px] pb-[26px] text-white"
      style={{ backgroundColor: card.art.ground }}
    >
      <PosterArt art={card.art} seen={seen} />
      <h2 className="relative text-[length:min(43px,13.2cqi)] leading-[0.98] font-bold tracking-[-0.04em] break-normal whitespace-pre-line">
        {card.title}
      </h2>
      <p className="relative mt-3 text-[17.5px] leading-[1.28] text-balance">
        {card.line}
      </p>
    </li>
  )
}

/** Over the row's edge, on a computer: a finger slides the cards. */
function TurnKey({
  way,
  hidden,
  onClick,
}: {
  way: 'back' | 'on'
  hidden: boolean
  onClick: () => void
}) {
  const Icon = way === 'back' ? ArrowLeftIcon : ArrowRightIcon
  return (
    <button
      type="button"
      aria-label={way === 'back' ? 'Carte précédente' : 'Carte suivante'}
      onClick={onClick}
      className={cn(
        'card-surface text-primary focus-visible:ring-ring/50 absolute top-[203px] hidden size-[54px] items-center justify-center rounded-full outline-none focus-visible:ring-[3px] md:flex',
        way === 'back' ? '-left-[18px]' : 'right-[10px]',
        hidden && 'md:hidden',
      )}
    >
      <Icon className="size-[24px]" />
    </button>
  )
}

/**
 * « Grandes cartes à faire défiler » (#1855, the owner, 2026-12-31, over six
 * paragraphs nobody read): one idea a card, in full colour, the next one
 * showing at the edge. In Réglages › Confidentialité and on the public legal
 * pages. `label` names the row for a screen reader.
 */
export function PosterRow({
  label,
  cards,
}: {
  label: string
  cards: readonly Poster[]
}) {
  const { row, at, reached, look, turn } = useCardRow(cards.length)
  return (
    <div>
      <div className="relative -mx-4 sm:-mx-6 md:mx-0">
        <ul
          ref={row}
          aria-label={label}
          // Scrolled with the arrow keys.
          tabIndex={0}
          onScroll={look}
          className="focus-visible:ring-ring/50 relative flex snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] gap-3 overflow-x-auto overscroll-x-contain px-4 outline-none focus-visible:ring-[3px] sm:scroll-px-6 sm:px-6 md:scroll-px-0 md:rounded-[32px] md:px-0 [&::-webkit-scrollbar]:hidden"
        >
          {cards.map((card, index) => (
            <Card key={card.id} card={card} seen={index <= reached} />
          ))}
        </ul>
        <TurnKey way="back" hidden={at === 0} onClick={() => turn(-1)} />
        <TurnKey
          way="on"
          hidden={at === cards.length - 1}
          onClick={() => turn(1)}
        />
      </div>
      <div aria-hidden className="mt-4 flex justify-center gap-[7px]">
        {cards.map((card, index) => (
          <span
            key={card.id}
            className={cn(
              'bg-primary h-[8px] rounded-full transition-[width,opacity]',
              index === at ? 'w-[26px]' : 'w-[8px] opacity-25',
            )}
          />
        ))}
      </div>
    </div>
  )
}

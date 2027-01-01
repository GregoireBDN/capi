import { DECK_SWIPE } from '@capi/shared/welcome-deck'
import type { DeckAnswers, DeckCard } from '@capi/shared/welcome-deck'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { CheckIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent } from 'react'
import { prefersReducedMotion } from '#/lib/reduced-motion'
import { NeedPicture } from './NeedPicture'

/** A card just answered, on its way out from where the finger left it. */
interface Leaving {
  card: DeckCard
  yes: boolean
  from: number
}

function CardFace({ card }: { card: DeckCard }) {
  return (
    <>
      <div className="bg-background flex min-h-0 flex-1 flex-col justify-center-safe gap-1.5 overflow-hidden rounded-[20px] px-4 py-3">
        <NeedPicture parts={card.picture} />
      </div>
      <h2 className="font-heading mx-1 mt-4 text-[25px] leading-[1.08] font-semibold tracking-tight text-balance max-[359px]:mt-3 max-[359px]:text-[21px]">
        {card.question}
      </h2>
      <p className="text-muted-foreground mx-1 mt-1 min-h-[2.7em] text-[17px] leading-[1.35] max-[359px]:text-[15px]">
        {card.say}
      </p>
    </>
  )
}

/** « Oui » or « Non » on the card, clearer as it is pulled. */
function Stamp({ yes, children }: { yes: boolean; children: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'absolute top-[30px] rounded-full px-[18px] py-2.5 text-[24px] leading-none font-bold',
        yes
          ? 'bg-primary text-primary-foreground left-7 -rotate-10'
          : 'bg-foreground text-background right-7 rotate-10',
      )}
      style={{
        opacity: `clamp(0, calc(var(--pull) * ${yes ? 1 : -1}), 1)`,
      }}
    >
      {children}
    </span>
  )
}

const CARD =
  'card-surface absolute inset-0 flex flex-col rounded-[30px] p-4 max-[359px]:p-3'

/** Three keys side by side, whole words down to 320px. */
const KEY = 'whitespace-nowrap max-[389px]:px-1.5 max-[359px]:text-[0.75rem]'

/** How far the card is pulled, as the styles read it. */
const pulled = (x: number) =>
  ({
    '--x': `${x}px`,
    '--tilt': `${x / 20}deg`,
    '--pull': x / DECK_SWIPE,
  }) as CSSProperties

/**
 * The cards of « On garde quoi ? », one at a time: pulled to the right it
 * is « Oui », to the left « Non » (the owner, 2027-01-01, « un peu comme
 * sur Tinder »), as the two keys and the arrow keys of a computer say. The
 * next card answers at once, while the last one leaves; « Retour » brings
 * it back with its answer.
 */
export function NeedCards({
  cards,
  at,
  answers,
  onAnswer,
  onBack,
}: {
  cards: readonly DeckCard[]
  /** The card asked. */
  at: number
  /** What was answered: a card taken back says its own. */
  answers: DeckAnswers
  onAnswer: (yes: boolean) => void
  /** The card before, or the screen before the first one. */
  onBack: () => void
}) {
  const card = cards[at]!
  const given = answers[card.id]
  const start = useRef<number | null>(null)
  const [x, setX] = useState(0)
  const [leaving, setLeaving] = useState<Leaving | null>(null)
  /** The card comes back from the side it left by. */
  const [back, setBack] = useState(false)

  const answer = (yes: boolean) => {
    if (!prefersReducedMotion()) setLeaving({ card, yes, from: x })
    start.current = null
    setX(0)
    setBack(false)
    onAnswer(yes)
  }
  const latest = useRef(answer)
  useEffect(() => {
    latest.current = answer
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') latest.current(true)
      else if (event.key === 'ArrowLeft') latest.current(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const drop = (event: PointerEvent, settled: boolean) => {
    if (start.current === null) return
    const by = event.clientX - start.current
    start.current = null
    if (settled && Math.abs(by) > DECK_SWIPE) answer(by > 0)
    else setX(0)
  }

  return (
    <>
      <div className="space-y-3">
        <div
          role="img"
          aria-label={`${at + 1} sur ${cards.length}`}
          className="flex gap-1.5"
        >
          {cards.map((one, index) => (
            <span
              key={one.id}
              className={cn(
                'h-1.5 flex-1 rounded-full transition-colors duration-300',
                index <= at ? 'bg-primary' : 'bg-primary/25',
              )}
            />
          ))}
        </div>
        <h1 className="font-heading text-[30px] leading-tight font-semibold tracking-tight max-[359px]:text-[24px]">
          On garde quoi&nbsp;?
        </h1>
      </div>
      <div className="relative mb-4 min-h-[330px] max-[359px]:min-h-[290px] flex-1 touch-pan-y select-none sm:min-h-[420px] sm:flex-none max-h-[430px]">
        {/* The next ones, under it. */}
        {cards.length > at + 2 && (
          <div
            aria-hidden
            className={cn(CARD, 'translate-y-[38px] scale-90 opacity-30')}
          />
        )}
        {cards.length > at + 1 && (
          <div
            aria-hidden
            className={cn(CARD, 'translate-y-[20px] scale-95 opacity-55')}
          />
        )}
        <div
          key={card.id}
          className={cn(
            CARD,
            'need-card cursor-grab active:cursor-grabbing',
            back && given !== undefined && 'need-card-back',
          )}
          data-pulled={x === 0 ? undefined : ''}
          style={{ ...pulled(x), '--to': given ? 1 : -1 } as CSSProperties}
          onPointerDown={(event) => {
            start.current = event.clientX
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={(event) => {
            if (start.current !== null) setX(event.clientX - start.current)
          }}
          onPointerUp={(event) => drop(event, true)}
          onPointerCancel={(event) => drop(event, false)}
        >
          <CardFace card={card} />
          <Stamp yes>Oui</Stamp>
          <Stamp yes={false}>Non</Stamp>
        </div>
        {leaving && (
          <div
            key={`${leaving.card.id}-leaving`}
            aria-hidden
            className={cn(CARD, 'need-card-leaving pointer-events-none')}
            style={
              {
                ...pulled(leaving.from),
                '--to': leaving.yes ? 1 : -1,
              } as CSSProperties
            }
            onAnimationEnd={() => setLeaving(null)}
          >
            <CardFace card={leaving.card} />
          </div>
        )}
      </div>
      {/* The way back on the left; an answer given before keeps its tick. */}
      <div className="mt-auto grid grid-cols-3 gap-2 sm:mt-2">
        <Button
          variant="secondary"
          ghost
          size="lg"
          fullWidth
          className={KEY}
          onClick={() => {
            setLeaving(null)
            setBack(true)
            onBack()
          }}
        >
          Retour
        </Button>
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          className={KEY}
          aria-pressed={given === false}
          iconStart={given === false ? <CheckIcon /> : undefined}
          onClick={() => answer(false)}
        >
          Non
        </Button>
        <Button
          size="lg"
          fullWidth
          className={KEY}
          aria-pressed={given === true}
          iconStart={given === true ? <CheckIcon /> : undefined}
          onClick={() => answer(true)}
        >
          Oui
        </Button>
      </div>
    </>
  )
}

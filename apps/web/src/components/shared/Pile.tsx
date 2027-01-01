import { Amount, cn } from '@capi/ui'
import type { ReactNode } from 'react'
import { CardsBehind, PILE_FOOT } from './CardsBehind'

/** The line of a pile's card: a disc, `PileWords`. */
export const PILE_LINE =
  'motion-safe:animate-in fade-in slide-in-from-bottom-2 duration-200 flex w-full items-center gap-3 text-left max-[350px]:gap-2'

/**
 * The first card of a pile of questions, the edges of the others under it
 * (#1649): a statement's « À décider », « Peut-être refusés » (#1865).
 */
export function PileCard({
  count,
  children,
}: {
  /** How many wait, this one included. */
  count: number
  children: ReactNode
}) {
  return (
    <div className="relative" style={{ paddingBottom: PILE_FOOT }}>
      <CardsBehind count={count - 1} />
      <div className="card-surface relative rounded-[1.25rem] p-4 max-[350px]:p-3">
        {children}
      </div>
    </div>
  )
}

/** Who, what is asked and how much. */
export function PileWords({
  name,
  words,
  cents,
  figure,
}: {
  name: string
  words: string
  cents: number
  /** In place of the amount: one in another currency. */
  figure?: string | null
}) {
  return (
    <>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate font-semibold">{name}</span>
        <span className="text-muted-foreground line-clamp-2 text-xs max-[350px]:text-[14px]">
          {words}
        </span>
      </span>
      <span className="font-figure shrink-0 text-[24px] whitespace-nowrap max-[350px]:text-[21px]">
        {figure ?? (
          <Amount cents={cents} sign={cents > 0 ? 'always' : 'none'} />
        )}
      </span>
    </>
  )
}

/** The card's keys: the answer kept without any first, in blue. */
export function AnswerKeys<TAnswer extends string>({
  name,
  answers,
  disabled = false,
  onAnswer,
}: {
  name: string
  answers: readonly { value: TAnswer; label: string }[]
  disabled?: boolean
  onAnswer: (answer: TAnswer) => void
}) {
  const three = answers.length > 2
  return (
    <div
      role="group"
      aria-label={`Réponse pour ${name}`}
      className={cn(
        'mt-3.5 grid gap-2.5 max-[350px]:gap-1.5',
        three ? 'grid-cols-3 gap-2' : 'grid-cols-2',
      )}
    >
      {answers.map(({ value, label }, index) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          onClick={() => onAnswer(value)}
          className={cn(
            'focus-visible:ring-ring/50 h-[46px] min-w-0 rounded-full text-[16px] font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] active:scale-[0.97] motion-safe:transition-transform',
            three && 'max-[430px]:text-[15px] max-[380px]:text-[13px]',
            index === 0
              ? 'bg-primary text-primary-foreground'
              : 'bg-glass-fill text-primary hover:bg-muted',
          )}
        >
          <span className="cap-trim">{label}</span>
        </button>
      ))}
    </div>
  )
}

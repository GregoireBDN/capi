import type { ReactNode } from 'react'
import { ArrowUpRightIcon, ChevronRightIcon } from 'lucide-react'
import { Meter, cn } from '@capi/ui'
import { answerDay } from '@capi/shared/answer-day'
import { ownAskLink } from '@capi/shared/ask-phrases'
import { choicesOf, unbroken } from '@capi/shared/conversation'
import { formatBudgetAmount, formatCents } from '@capi/shared/money'
import { ANSWER_TONE } from '@capi/shared/tones'
import type {
  AssistantGaugeDto,
  AssistantReplyDto,
  AssistantRowDto,
} from '#/api/types.gen'
import { AssistantLogo, useConnectedOnceRead } from '#/components/access'
import { TONE_COLORS } from '#/components/shared'
import { AnswerFigure } from './AnswerFigure'
import { AskPills } from './AskPills'
import type { PickedWord } from './AskedBubble'
import { DayMark } from './DayMark'
import type { NamedThing } from './entries'
import { Learnt } from './Learnt'
import type { CapiAsking, CapiTurn } from './use-conversation'

/** What a bubble may do: ask again, or open a page of Capi. */
export interface BubbleKeys {
  onAsk: (asking: CapiAsking) => void
  onOpenLink: (link: NonNullable<AssistantReplyDto['link']>) => void
  /** A row without a page of its own opens the answer's. */
  onOpenRow: (row: AssistantRowDto, link: AssistantReplyDto['link']) => void
  /** The search's own row of a thing: its mark, a shop's in `color`. */
  entryOf: (
    thing: { kind: string; id: string },
    color?: string,
  ) => NamedThing | undefined
}

/** Every mark at one size, in a bubble: a person's is larger elsewhere. */
export const MARK = 'grid size-[40px] shrink-0 place-items-center *:size-[40px]'

const KEY =
  'focus-visible:ring-ring/85 mt-[14px] flex min-h-[44px] w-full items-center justify-center gap-[4px] rounded-full px-[16px] text-[16px] font-semibold outline-none focus-visible:ring-3'
/** Beside a key that matters more. */
const KEY_BESIDE =
  'bg-primary/10 text-primary active:bg-primary/20 md:hover:bg-primary/15 mt-[8px]'

/** Capi's bubble: on the left, white, its corner towards the field. */
export function Said({
  wide,
  children,
}: {
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'card-surface bubble-in max-w-[88%] rounded-[22px] rounded-bl-[6px] p-[16px]',
        wide ? '@container w-full' : 'w-fit',
      )}
    >
      {children}
    </div>
  )
}

/** An answer (#1670): a title, a figure, its bar, a few rows; few words. */
export function AnswerBubble({
  turn,
  reply,
  keys,
  word,
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
  /** Null but for the last question's answer. */
  word: PickedWord | null
}) {
  const { shape, link, rows, gauge } = reply
  const figure = shape === 'figure'
  const thing = reply.thing ? keys.entryOf(reply.thing) : undefined
  // One colour an answer (#1724): its mark, its chart, its bar, and its rows
  // that have none of their own.
  const color = thing?.color ?? TONE_COLORS[ANSWER_TONE]
  return (
    <Said wide={figure || rows.length > 0}>
      <Title
        reply={reply}
        mark={thing?.mark}
        onOpen={figure && link ? () => keys.onOpenLink(link) : undefined}
      />
      <AnswerFigure reply={reply} color={color} />
      {gauge && <Gauge gauge={gauge} color={color} />}
      {rows.length > 0 && (
        <ul className="-mx-[8px] mt-[10px]">
          {rows.map((row) => (
            <AnswerRow
              key={`${row.kind}-${row.id}`}
              row={row}
              reply={reply}
              color={color}
              mark={keys.entryOf(row, color)?.mark}
              onOpen={() => keys.onOpenRow(row, link)}
            />
          ))}
        </ul>
      )}
      {reply.note && (
        <p className="text-muted-foreground mt-[10px] text-[14px]">
          {reply.note}
        </p>
      )}
      <AnswerKeys turn={turn} reply={reply} keys={keys} word={word} />
      {turn.learnt && <Learnt learnt={turn.learnt} onUndo={word?.onUndo} />}
    </Said>
  )
}

/** What the bubble offers to do, by what kind of answer it is. */
function AnswerKeys({
  turn,
  reply: { shape, choices, link, read },
  keys,
  word,
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
  word: PickedWord | null
}) {
  if (shape === 'choices')
    return (
      <AskPills
        pills={choicesOf(turn, choices).map((asking) => ({ asking }))}
        onAsk={keys.onAsk}
        className="mt-[12px] flex-wrap"
      />
    )
  // A figure's name is its key already.
  if (shape === 'figure') return null
  const open = () => link && keys.onOpenLink(link)
  if (shape === 'claude')
    return <HandOver question={turn.question} onConnect={open} />
  // The word nothing is called: said once, understood from then on.
  const learns = word !== null && read.unknown !== null
  return (
    <>
      {learns && (
        <button
          type="button"
          className={cn(KEY, 'key-primary')}
          onClick={word.onLearn}
        >
          Dire ce que c’est
        </button>
      )}
      {link && (
        <button
          type="button"
          className={cn(KEY, learns ? KEY_BESIDE : 'key-primary')}
          onClick={open}
        >
          {link.label}
          <ChevronRightIcon aria-hidden className="size-[18px]" />
        </button>
      )}
    </>
  )
}

/**
 * The question in the user's own assistant (#1673): typed there, sent by
 * them. None connected yet, the key goes where one is.
 */
function HandOver({
  question,
  onConnect,
}: {
  question: string
  onConnect: () => void
}) {
  const connected = useConnectedOnceRead()
  const link = ownAskLink(question, connected ?? [])
  return (
    // Its place is kept while the assistants are read: the key never changes.
    <div className={cn(!connected && 'invisible')}>
      <p className="text-muted-foreground mt-[6px] text-[15px]">
        {link
          ? 'Votre question y sera déjà écrite.'
          : 'Branchez-le à Capi une fois, il aura vos chiffres.'}
      </p>
      {link ? (
        <a
          href={link.href}
          target="_blank"
          rel="noreferrer noopener"
          className={cn(KEY, 'key-primary')}
        >
          Ouvrir {link.label}
          <ArrowUpRightIcon aria-hidden className="size-[18px]" />
        </a>
      ) : (
        <button
          type="button"
          className={cn(KEY, 'key-primary')}
          onClick={onConnect}
        >
          Brancher Claude
          <ChevronRightIcon aria-hidden className="size-[18px]" />
        </button>
      )}
    </div>
  )
}

/** The mark and the name; a figure's opens the page that has it all. */
function Title({
  reply,
  mark,
  onOpen,
}: {
  reply: AssistantReplyDto
  mark?: ReactNode
  onOpen?: () => void
}) {
  const drawn =
    reply.shape === 'claude' ? <AssistantLogo id="claude" size="sm" /> : mark
  const inside = (
    <>
      {drawn && (
        <span aria-hidden className={MARK}>
          {drawn}
        </span>
      )}
      <span className="min-w-0 text-[16px] leading-snug font-semibold">
        {unbroken(reply.title)}
      </span>
    </>
  )
  if (!onOpen) return <p className="flex items-center gap-[10px]">{inside}</p>
  return (
    <button
      type="button"
      onClick={onOpen}
      className="touch-hitbox focus-visible:ring-ring/85 relative flex min-h-[40px] w-full items-center gap-[10px] rounded-[14px] text-left outline-none focus-visible:ring-3"
    >
      {inside}
      <span className="sr-only">, ouvrir {reply.link?.label}</span>
      <ChevronRightIcon
        aria-hidden
        className="text-muted-foreground ml-auto size-5 shrink-0"
      />
    </button>
  )
}

function Gauge({ gauge, color }: { gauge: AssistantGaugeDto; color: string }) {
  const over = gauge.usedCents > gauge.totalCents
  return (
    <>
      <Meter
        value={gauge.usedCents}
        max={gauge.totalCents}
        color={over ? undefined : color}
        tone={over ? 'over' : undefined}
        className="mt-[12px]"
      />
      <p className="text-muted-foreground mt-[8px] text-[15px] tabular-nums">
        {formatBudgetAmount(gauge.usedCents)} sur{' '}
        {formatBudgetAmount(gauge.totalCents)}
      </p>
    </>
  )
}

function AnswerRow({
  row,
  reply,
  color,
  mark,
  onOpen,
}: {
  row: AssistantRowDto
  reply: AssistantReplyDto
  /** The answer's. */
  color: string
  /** The thing's own; an operation has its day instead. */
  mark?: ReactNode
  onOpen: () => void
}) {
  const day = row.date ? answerDay(row.date, reply) : null
  const isMarked = day !== null && row.kind === 'operation'
  const under = isMarked ? day.year : day?.spoken
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="active:bg-accent md:hover:bg-month-band focus-visible:ring-ring/85 flex min-h-[48px] w-full items-center gap-[10px] rounded-[14px] px-[8px] text-left text-[16px] outline-none focus-visible:ring-3"
      >
        <span aria-hidden className={MARK}>
          {isMarked ? <DayMark day={day} color={color} /> : mark}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{row.name}</span>
          {isMarked && <span className="sr-only">, {day.spoken}</span>}
          {under && (
            <span
              aria-hidden={isMarked}
              className="text-muted-foreground block text-[13px]"
            >
              {under}
            </span>
          )}
        </span>
        {row.amountCents !== null && (
          <span className="shrink-0 tabular-nums">
            {formatCents(row.amountCents)}
          </span>
        )}
      </button>
    </li>
  )
}

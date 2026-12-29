import type { ReactNode } from 'react'
import { ChevronRightIcon } from 'lucide-react'
import { Meter, cn } from '@capi/ui'
import { choicesOf } from '@capi/shared/conversation'
import { formatBudgetAmount, formatCents } from '@capi/shared/money'
import type {
  AssistantGaugeDto,
  AssistantReplyDto,
  AssistantRowDto,
} from '#/api/types.gen'
import { AssistantLogo } from '#/components/access'
import { AskPills } from './AskPills'
import type { SearchEntry } from './entries'
import { formatShortDay, operationMark } from './entries'
import type { CapiAsking, CapiTurn } from './use-conversation'

/** What a bubble may do: ask again, or open a page of Capi. */
export interface BubbleKeys {
  onAsk: (asking: CapiAsking) => void
  onOpenLink: (link: NonNullable<AssistantReplyDto['link']>) => void
  onOpenRow: (row: AssistantRowDto) => void
  /** The search's own row of a thing: its mark. */
  entryOf: (thing: { kind: string; id: string }) => SearchEntry | undefined
}

/** Every mark of a bubble at one size: a person's is larger elsewhere. */
const MARK = 'grid size-[40px] shrink-0 place-items-center *:size-[40px]'

const KEY =
  'key-primary focus-visible:ring-ring/85 mt-[14px] flex min-h-[44px] w-full items-center justify-center gap-[4px] rounded-full px-[16px] text-[16px] font-semibold outline-none focus-visible:ring-3'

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
}: {
  turn: CapiTurn
  reply: AssistantReplyDto
  keys: BubbleKeys
}) {
  const { shape, link, rows, gauge, amountCents } = reply
  const figure = shape === 'figure'
  return (
    <Said wide={figure || rows.length > 0}>
      <Title
        reply={reply}
        mark={reply.thing ? keys.entryOf(reply.thing)?.mark : undefined}
        onOpen={figure && link ? () => keys.onOpenLink(link) : undefined}
      />
      {amountCents !== null && (
        <p className="font-figure mt-[10px] text-[min(44px,14cqi)] leading-none whitespace-nowrap">
          {formatCents(amountCents)}
        </p>
      )}
      {reply.caption && (
        <p className="text-muted-foreground mt-[6px] text-[15px]">
          {reply.caption}
        </p>
      )}
      {gauge && (
        <Gauge
          gauge={gauge}
          color={reply.thing ? keys.entryOf(reply.thing)?.color : undefined}
        />
      )}
      {rows.length > 0 && (
        <ul className="-mx-[8px] mt-[10px]">
          {rows.map((row) => (
            <AnswerRow
              key={`${row.kind}-${row.id}`}
              row={row}
              mark={
                row.kind === 'operation'
                  ? operationMark()
                  : keys.entryOf(row)?.mark
              }
              onOpen={() => keys.onOpenRow(row)}
            />
          ))}
        </ul>
      )}
      {reply.note && (
        <p className="text-muted-foreground mt-[10px] text-[14px]">
          {reply.note}
        </p>
      )}
      {shape === 'choices' && (
        <AskPills
          askings={choicesOf(turn, reply.choices)}
          onAsk={keys.onAsk}
          className="mt-[12px] flex-wrap"
        />
      )}
      {!figure && link && (
        <button
          type="button"
          className={KEY}
          onClick={() => keys.onOpenLink(link)}
        >
          {link.label}
          <ChevronRightIcon aria-hidden className="size-[18px]" />
        </button>
      )}
    </Said>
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
        {reply.title}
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

function Gauge({ gauge, color }: { gauge: AssistantGaugeDto; color?: string }) {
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
  mark,
  onOpen,
}: {
  row: AssistantRowDto
  mark?: ReactNode
  onOpen: () => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="active:bg-accent md:hover:bg-month-band focus-visible:ring-ring/85 flex min-h-[48px] w-full items-center gap-[10px] rounded-[14px] px-[8px] text-left text-[16px] outline-none focus-visible:ring-3"
      >
        <span aria-hidden className={MARK}>
          {mark}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{row.name}</span>
          {row.date && (
            <span className="text-muted-foreground block text-[13px]">
              {formatShortDay(row.date)}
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

/**
 * An answer of the assistant read aloud (#1677), the web's and the phone
 * app's: short, made for the ear. The figure and what it is, the first rows,
 * never a list to its end. « Mode discret » keeps its amounts silent.
 */

import { answerRow } from './answer-row'
import { saidFigure } from './conversation'
import { leftOutWords } from './conversation-words'
import { HIDDEN_AMOUNT } from './discreet'
import { forTheEar } from './for-the-ear'
import { formatBudgetAmount } from './money'
import { entryWords } from './prepared-entry'
import type { PreparedEntry } from './prepared-entry'

/** A list goes on for the eyes: « et 2 autres ». */
const ROWS_SAID = 3

type Figure = Parameters<typeof saidFigure>[0]
type Row = Parameters<typeof answerRow>[0]

/** What is read of the API's reply. */
export interface SpokenReply extends Figure {
  readonly shape: string
  readonly title: string
  readonly gauge: {
    readonly usedCents: number
    readonly totalCents: number
  } | null
  readonly rows: readonly Row[]
  readonly note: string | null
  readonly choices: readonly { readonly label: string }[]
  readonly read: { readonly unused: readonly string[] }
  readonly link: Parameters<typeof answerRow>[1]['link']
  readonly prepared?: PreparedEntry | null
}

const isHidden = (text: string | null) => text?.includes(HIDDEN_AMOUNT) ?? false

function figureWords(reply: SpokenReply): string | null {
  const { big, inWords, under } = saidFigure(reply)
  return [big, under].filter(Boolean).join(inWords ? ', ' : ' ') || null
}

function gaugeWords({ gauge }: SpokenReply): string | null {
  // Nothing used yet: the figure is the whole of it.
  if (!gauge || gauge.usedCents === 0) return null
  const [used, total] = [gauge.usedCents, gauge.totalCents].map(
    formatBudgetAmount,
  )
  return isHidden(used) ? null : `${used} sur ${total}`
}

function rowWords(reply: SpokenReply): (string | null)[] {
  // Under a figure, the operations are its detail: for the eyes.
  const isDetail = ({ kind }: Row) =>
    kind === 'operation' && saidFigure(reply).big !== null
  const rows = reply.rows.filter((row) => !isDetail(row))
  const left = rows.length - ROWS_SAID
  return [
    ...rows.slice(0, ROWS_SAID).map((row) => {
      const { spoken, value } = answerRow(row, reply)
      return isHidden(value) ? spoken.replace(`, ${value}`, '') : spoken
    }),
    left > 0 ? `Et ${left} autre${left > 1 ? 's' : ''}` : null,
  ]
}

/** What the voice says of an answer. */
export function spokenAnswer(reply: SpokenReply, thisMonth?: string): string {
  const { title, prepared, shape, choices, note, read } = reply
  const entry = prepared ? entryWords(prepared, thisMonth) : null
  return [
    title,
    ...(entry
      ? [entry.kind, [entry.figure, entry.under].filter(Boolean).join(', ')]
      : [figureWords(reply), gaugeWords(reply), ...rowWords(reply)]),
    shape === 'choices' ? choices.map(({ label }) => label).join(', ') : null,
    leftOutWords(read.unused),
    note,
  ]
    .flatMap((words) => (words ? [forTheEar(words)] : []))
    .map((words) => (/[.?!…]$/.test(words) ? words : `${words}.`))
    .join(' ')
}

import type { RecapLine, TransferRecap } from '@capi/shared/transfer-recap'
import { monthOf } from '@capi/shared/calendar'
import { beforeTitle } from './format'

/*
 * What the recap picture shows (#1178), apart from how it is drawn: its
 * blocks, the same lines grouped (« CAF ×4 »), a long block cut to its
 * first lines and « + 3 autres », or the blocks spread over several
 * pictures.
 */

/** How a long recap fits: one picture, grouped and cut, or several. */
export type RecapFit = 'group' | 'pages' | 'long'

export interface PictureLine {
  key: string
  name: string
  /** « 6 déc. », « sept. → déc. », « 3 lignes ». */
  when: string
  /** Signed for the owner, integer cents. */
  cents: number
  color: string | null
  icon: string | null
  /** How many lines it stands for (« ×4 »). */
  count: number
  /** « + 3 autres »: the lines left out. */
  rest?: boolean
}

export interface PictureBlock {
  title: string
  cents: number
  lines: PictureLine[]
}

/** At most this many lines per block once grouped (`group`). */
const MAX_LINES = 6
/** At most this many rows (titles count as one and a half) per picture. */
const PAGE_ROWS = 16

const day = new Intl.DateTimeFormat('fr-FR', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})
const month = new Intl.DateTimeFormat('fr-FR', {
  month: 'short',
  timeZone: 'UTC',
})
const at = (date: string) => new Date(`${date}T00:00:00Z`)

function blocksOf(recap: TransferRecap, name: string) {
  return [
    {
      // Open from before the start day (#1213): one sum, first, no detail.
      title: recap.from === null ? 'Avant' : beforeTitle(recap.from),
      sign: Math.sign(recap.beforeCents) || 1,
      lines:
        recap.beforeCents === 0 || recap.from === null
          ? []
          : [
              {
                key: 'before',
                name:
                  recap.before.length > 1
                    ? `${recap.before.length} dépenses à régler`
                    : 'Une dépense à régler',
                date: recap.from,
                cents: Math.abs(recap.beforeCents),
                ofCents: null,
                color: null,
                icon: null,
              },
            ],
      cents: recap.beforeCents,
    },
    {
      title: `${name} me doit`,
      sign: 1,
      lines: recap.theirs,
      cents: recap.theirsCents,
    },
    {
      title: 'Déjà viré',
      sign: -1,
      lines: recap.theirPayments,
      cents: -recap.theirPaymentsCents,
    },
    {
      title: `Je dois à ${name}`,
      sign: -1,
      lines: recap.mine,
      cents: -recap.mineCents,
    },
    {
      title: 'Déjà payé',
      sign: 1,
      lines: recap.myPayments,
      cents: recap.myPaymentsCents,
    },
    {
      title: 'À venir, réglé d’avance',
      sign: 1,
      lines: recap.ticked,
      cents: recap.tickedCents,
    },
  ].filter((block) => block.lines.length > 0)
}

function single(line: RecapLine, sign: number): PictureLine {
  return {
    key: line.key,
    name: line.name,
    when: day.format(at(line.date)),
    cents: sign * line.cents,
    color: line.color,
    icon: line.icon,
    count: 1,
  }
}

/** « déc. » within a month, « sept. → déc. » across months. */
function span(from: string, to: string): string {
  const [a, b] = [month.format(at(from)), month.format(at(to))]
  return monthOf(from) === monthOf(to) ? a : `${a} → ${b}`
}

/** Lines of the same name as one: « CAF ×4 · sept. → déc. ». */
function grouped(lines: readonly RecapLine[], sign: number): PictureLine[] {
  const byName = new Map<string, RecapLine[]>()
  for (const line of lines) {
    byName.set(line.name, [...(byName.get(line.name) ?? []), line])
  }
  return [...byName.values()].map((same) => {
    const first = same[0]
    if (same.length === 1) return single(first, sign)
    const last = same[same.length - 1]
    return {
      key: first.key,
      name: first.name,
      when: span(first.date, last.date),
      cents: sign * same.reduce((sum, line) => sum + line.cents, 0),
      color: first.color,
      icon: first.icon,
      count: same.length,
    }
  })
}

/** The first lines, largest first, then « + N autres » with their sum. */
function cut(lines: PictureLine[]): PictureLine[] {
  if (lines.length <= MAX_LINES) return lines
  const kept = [...lines]
    .sort((a, b) => Math.abs(b.cents) - Math.abs(a.cents))
    .slice(0, MAX_LINES - 1)
  const left = lines.filter((line) => !kept.includes(line))
  return [
    ...lines.filter((line) => kept.includes(line)),
    {
      key: 'rest',
      name: `+ ${left.length} autres`,
      when: `${left.reduce((n, line) => n + line.count, 0)} lignes`,
      cents: left.reduce((sum, line) => sum + line.cents, 0),
      color: null,
      icon: null,
      count: 1,
      rest: true,
    },
  ]
}

export function pictureBlocks(
  recap: TransferRecap,
  name: string,
  fit: RecapFit,
): PictureBlock[] {
  return blocksOf(recap, name).map((block) => ({
    title: block.title,
    cents: block.cents,
    lines:
      fit === 'group'
        ? cut(grouped(block.lines, block.sign))
        : block.lines.map((line) => single(line, block.sign)),
  }))
}

/**
 * Blocks spread over pictures of at most `PAGE_ROWS` rows; a block too
 * long for what is left of a picture goes on, under its title, on the next.
 */
export function pages(blocks: readonly PictureBlock[]): PictureBlock[][] {
  const out: PictureBlock[][] = [[]]
  let rows = 0
  for (const block of blocks) {
    let lines = block.lines
    while (lines.length > 0) {
      if (rows + 2.5 > PAGE_ROWS) {
        out.push([])
        rows = 0
      }
      const room = Math.floor(PAGE_ROWS - rows - 1.5)
      const part = lines.slice(0, room)
      lines = lines.slice(room)
      out[out.length - 1]?.push({ ...block, lines: part })
      rows += 1.5 + part.length
    }
  }
  return out
}

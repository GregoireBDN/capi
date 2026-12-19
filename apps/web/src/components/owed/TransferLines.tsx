import { CategoryIcon, cn } from '@capi/ui'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { beforeTitle, monthWord, shortDay } from './format'
import { refundParts, shadeOf } from './RefundMonth'
import type { RecapLine, TransferRecap } from './transfer-recap'

/** « +20 € », « −9,50 € »: whole euros without « ,00 » (#1213). */
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${shortCents(Math.abs(cents))}`
const toneOf = (cents: number) => (cents < 0 ? OWE_TONE : OWED_TONE)

/** The left column: a chevron or a tick, always the same width. */
const LEAD = 'grid w-[28px] shrink-0 place-items-center'

const plural = (count: number, one: string, many: string) =>
  `${count} ${count > 1 ? many : one}`

interface Group {
  key: string
  title: string
  lines: RecapLine[]
  sign: 1 | -1
}

/** What happened since the start, in the order it is read. */
function groupsOf(recap: TransferRecap, name: string): Group[] {
  const groups: Group[] = [
    { key: 'theirs', title: `Payé pour ${name}`, lines: recap.theirs, sign: 1 },
    { key: 'mine', title: `Payé par ${name}`, lines: recap.mine, sign: -1 },
    {
      key: 'their-payments',
      title: 'Déjà remboursé',
      lines: recap.theirPayments,
      sign: -1,
    },
    {
      key: 'my-payments',
      title: `Déjà remboursé à ${name}`,
      lines: recap.myPayments,
      sign: 1,
    },
  ]
  return groups.filter((group) => group.lines.length > 0)
}

/** « 3 dépenses, 1 virement ». */
function monthSummary(recap: TransferRecap): string {
  const spent = recap.theirs.length + recap.mine.length
  const transfers = recap.theirPayments.length + recap.myPayments.length
  return [
    spent > 0 && plural(spent, 'dépense', 'dépenses'),
    transfers > 0 && plural(transfers, 'virement', 'virements'),
  ]
    .filter(Boolean)
    .join(', ')
}

const names = (lines: readonly RecapLine[]) =>
  lines.map((line) => line.name).join(', ')

/**
 * The refund by period (#1213, the owner's « A · Barre comme Budget »,
 * 2026-12-19): what was left before the month, the month itself, the
 * charges to come; each panel folded (« trop d'informations »), its dot the
 * colour of its part of the bar, its sum in one right-hand column. « À
 * venir » lists the charges, each ticked to be settled ahead or not.
 */
export function TransferLines({
  recap,
  name,
  month,
  ticks,
  onToggle,
}: {
  recap: TransferRecap
  name: string
  /** `YYYY-MM`: the current month, where the panels split. */
  month: string
  ticks: ReadonlySet<string>
  onToggle: (key: string) => void
}) {
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (key: string) =>
    setOpened((before) => {
      const next = new Set(before)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const parts = refundParts(recap)
  const groups = groupsOf(recap, name)
  const owing = recap.before.filter((line) => line.key !== 'offset')
  return (
    <div className="space-y-2">
      {recap.before.length > 0 && (
        <BlockCard
          shade={shadeOf(0, parts.before)}
          title={beforeTitle(recap.from ?? `${month}-01`)}
          detail={plural(owing.length, 'dépense à régler', 'dépenses à régler')}
          cents={parts.before}
          open={opened.has('before')}
          onToggle={() => toggle('before')}
        >
          {recap.before.map((line) => (
            <Line key={line.key} line={line} cents={line.sign * line.cents} />
          ))}
        </BlockCard>
      )}
      {groups.length > 0 && (
        <BlockCard
          shade={shadeOf(1, parts.month)}
          title={`En ${monthWord(month)}`}
          detail={monthSummary(recap)}
          cents={parts.month}
          open={opened.has('month')}
          onToggle={() => toggle('month')}
        >
          {groups.map((group) => (
            <section key={group.key} aria-label={group.title}>
              <h4 className="text-muted-foreground pt-2 text-xs font-semibold">
                {group.title}
              </h4>
              {group.lines.map((line) => (
                <Line
                  key={line.key}
                  line={line}
                  cents={group.sign * line.cents}
                />
              ))}
            </section>
          ))}
        </BlockCard>
      )}
      {recap.coming.length > 0 && (
        <BlockCard
          shade={shadeOf(2, parts.coming)}
          title={parts.dueOn ? `Prévu le ${shortDay(parts.dueOn)}` : 'À venir'}
          detail={names(recap.ticked.length > 0 ? recap.ticked : recap.coming)}
          cents={recap.tickedCents}
          open={opened.has('coming')}
          onToggle={() => toggle('coming')}
        >
          <ul aria-label="Régler d’avance">
            {recap.coming.map((line) => (
              <li key={line.key}>
                <ComingLine
                  line={line}
                  on={ticks.has(line.key)}
                  onToggle={() => onToggle(line.key)}
                />
              </li>
            ))}
          </ul>
        </BlockCard>
      )}
    </div>
  )
}

/**
 * A panel: its own card, the dot of its part of the bar, a title and a
 * short line, the sum, the chevron at the end, the lines once opened.
 */
function BlockCard({
  shade,
  title,
  detail,
  cents,
  open,
  onToggle,
  children,
}: {
  /** The background class of its part of the bar. */
  shade: string
  title: string
  detail: string
  cents: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="card-surface rounded-[1.1rem] px-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-14 w-full items-center gap-2.5 py-2 text-left"
      >
        <span
          aria-hidden
          className={cn('size-3 shrink-0 rounded-full', shade)}
        />
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-sm font-semibold">{title}</span>
          {detail && (
            <span className="text-muted-foreground block truncate text-xs">
              {detail}
            </span>
          )}
        </span>
        <span
          className={cn(
            'text-sm font-semibold whitespace-nowrap tabular-nums',
            toneOf(cents),
          )}
        >
          {signed(cents)}
        </span>
        <span aria-hidden className={LEAD}>
          <ChevronDownIcon
            className={cn(
              'text-muted-foreground size-4 transition-transform',
              open && 'rotate-180',
            )}
          />
        </span>
      </button>
      {open && <div className="pb-2">{children}</div>}
    </section>
  )
}

function ComingLine({
  line,
  on,
  onToggle,
}: {
  line: RecapLine
  on: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      onClick={onToggle}
      className="flex min-h-12 w-full items-center gap-2 text-left"
    >
      <span aria-hidden className={LEAD}>
        <span
          className={cn(
            'grid size-[22px] place-items-center rounded-full',
            on ? 'bg-primary text-primary-foreground' : 'track-surface',
          )}
        >
          {on && <CheckIcon className="size-3.5" />}
        </span>
      </span>
      <LineBody line={line} cents={line.cents} dim={!on} />
    </button>
  )
}

function Line({ line, cents }: { line: RecapLine; cents: number }) {
  return (
    <div className="flex min-h-12 items-center gap-2">
      <LineBody line={line} cents={cents} />
    </div>
  )
}

function LineBody({
  line,
  cents,
  dim = false,
}: {
  line: RecapLine
  cents: number
  dim?: boolean
}) {
  return (
    <>
      <span className={cn('shrink-0', dim && 'opacity-45')}>
        <CategoryIcon icon={line.icon} color={line.color} />
      </span>
      <span className={cn('min-w-0 flex-1 leading-tight', dim && 'opacity-45')}>
        <span className="block truncate text-sm">{line.name}</span>
        <span className="text-muted-foreground block text-xs">
          {shortDay(line.date)}
        </span>
      </span>
      <span
        className={cn(
          'text-sm whitespace-nowrap tabular-nums',
          dim
            ? 'text-muted-foreground line-through opacity-60'
            : 'text-foreground',
        )}
      >
        {signed(cents)}
      </span>
      <span aria-hidden className={LEAD} />
    </>
  )
}

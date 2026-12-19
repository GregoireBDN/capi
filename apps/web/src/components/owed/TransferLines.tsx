import { CategoryIcon, cn } from '@capi/ui'
import {
  CheckIcon,
  ChevronDownIcon,
  ClockIcon,
  HistoryIcon,
  LandmarkIcon,
  MinusIcon,
  PlusIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { OWE_TONE, OWED_TONE, shortCents } from './DebtArrows'
import { shortDay } from './format'
import type { RecapLine, TransferRecap } from './transfer-recap'

/** « +20 € », « −9,50 € »: whole euros without « ,00 » (#1213). */
const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${shortCents(Math.abs(cents))}`
const toneOf = (cents: number) => (cents < 0 ? OWE_TONE : OWED_TONE)

/** The left column: a chevron or a tick, always the same width. */
const LEAD = 'grid w-[28px] shrink-0 place-items-center'

interface Block {
  key: string
  title: string
  cents: number
  lines: RecapLine[]
  sign: 1 | -1
  mark: ReactNode
}

function blocksOf(recap: TransferRecap, name: string): Block[] {
  const blocks: Block[] = [
    {
      key: 'theirs',
      title: `Payé pour ${name}`,
      cents: recap.theirsCents,
      lines: recap.theirs,
      sign: 1,
      mark: <PlusIcon />,
    },
    {
      key: 'mine',
      title: `Payé par ${name}`,
      cents: -recap.mineCents,
      lines: recap.mine,
      sign: -1,
      mark: <MinusIcon />,
    },
    {
      key: 'their-payments',
      title: 'Déjà remboursé',
      cents: -recap.theirPaymentsCents,
      lines: recap.theirPayments,
      sign: -1,
      mark: <LandmarkIcon />,
    },
    {
      key: 'my-payments',
      title: `Déjà remboursé à ${name}`,
      cents: recap.myPaymentsCents,
      lines: recap.myPayments,
      sign: 1,
      mark: <LandmarkIcon />,
    },
  ]
  return blocks.filter((block) => block.lines.length > 0)
}

/**
 * The calculation (#1178, folded #1213): one panel per block, each a
 * signed sum that adds up to the refund, every figure in the same
 * right-hand column. Every panel starts folded (« trop d'informations »,
 * the owner, 2026-12-18); a tap on its title shows its lines. « Reste
 * d'avant » is what was open before the start day, a sum with no lines.
 * « À venir » lists the charges, each ticked to be settled ahead or not
 * (an unticked one fades and is struck).
 */
export function TransferLines({
  recap,
  name,
  ticks,
  onToggle,
}: {
  recap: TransferRecap
  name: string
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
  return (
    <div className="space-y-2">
      {blocksOf(recap, name).map((block) => (
        <BlockCard
          key={block.key}
          mark={block.mark}
          title={block.title}
          cents={block.cents}
          open={opened.has(block.key)}
          onToggle={() => toggle(block.key)}
        >
          {block.lines.map((line) => (
            <Line key={line.key} line={line} cents={block.sign * line.cents} />
          ))}
        </BlockCard>
      ))}
      {recap.beforeCents !== 0 && (
        <BlockCard
          mark={<HistoryIcon />}
          title="Reste d’avant"
          cents={recap.beforeCents}
        />
      )}
      {recap.coming.length > 0 && (
        <BlockCard
          mark={<ClockIcon />}
          title="À venir"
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
 * A panel: its own card, the sum on the title's line, the chevron at the
 * end, the lines shown once opened; without `onToggle`, a sum alone.
 */
function BlockCard({
  mark,
  title,
  cents,
  open = false,
  onToggle,
  children,
}: {
  /** The sign tile before the title: + / − / a transfer / a clock. */
  mark: ReactNode
  title: string
  cents: number
  open?: boolean
  onToggle?: () => void
  children?: ReactNode
}) {
  const head = (
    <>
      <span
        aria-hidden
        className={cn(
          'grid size-[34px] shrink-0 place-items-center rounded-[10px] [&_svg]:size-4 [&_svg]:stroke-[2.6]',
          cents < 0
            ? 'bg-orange-500/15 text-orange-700 dark:text-orange-400'
            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400',
        )}
      >
        {mark}
      </span>
      <span className="min-w-0 flex-1 text-[0.75rem] leading-tight font-semibold [overflow-wrap:normal]">
        {title}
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
        {onToggle && (
          <ChevronDownIcon
            className={cn(
              'text-muted-foreground size-4 transition-transform',
              open && 'rotate-180',
            )}
          />
        )}
      </span>
    </>
  )
  return (
    <section aria-label={title} className="card-surface rounded-[1.1rem] px-3">
      {onToggle ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="flex min-h-14 w-full items-center gap-2.5 text-left"
        >
          {head}
        </button>
      ) : (
        <div className="flex min-h-14 items-center gap-2.5">{head}</div>
      )}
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

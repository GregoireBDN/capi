import { cn, IconDisc } from '@capi/ui'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { formatCents } from '#/lib/money'
import { OWE_TONE, OWED_TONE } from './DebtArrows'
import { shortDay } from './format'
import type { RecapLine, TransferRecap } from './transfer-recap'

const signed = (cents: number) =>
  `${cents < 0 ? '−' : '+'}${formatCents(Math.abs(cents))}`
const toneOf = (cents: number) => (cents < 0 ? OWE_TONE : OWED_TONE)

/** The left column: a chevron or a tick, always the same width. */
const LEAD = 'grid w-[28px] shrink-0 place-items-center'

interface Block {
  key: string
  title: string
  cents: number
  lines: RecapLine[]
  sign: 1 | -1
}

function blocksOf(recap: TransferRecap, name: string): Block[] {
  const blocks: Block[] = [
    {
      key: 'theirs',
      title: `${name} vous doit`,
      cents: recap.theirsCents,
      lines: recap.theirs,
      sign: 1,
    },
    {
      key: 'their-payments',
      title: 'Déjà viré',
      cents: -recap.theirPaymentsCents,
      lines: recap.theirPayments,
      sign: -1,
    },
    {
      key: 'mine',
      title: 'Vous lui devez',
      cents: -recap.mineCents,
      lines: recap.mine,
      sign: -1,
    },
    {
      key: 'my-payments',
      title: 'Déjà payé',
      cents: recap.myPaymentsCents,
      lines: recap.myPayments,
      sign: 1,
    },
  ]
  return blocks.filter((block) => block.lines.length > 0)
}

/**
 * The calculation (#1178, the owner's « C · Le calcul », reworked
 * 2026-12-17): one card per block, each a signed sum that adds up to the
 * transfer, every figure in the same right-hand column; the chevron or the
 * tick in the left one. Every block shows its lines (the owner's list), a
 * tap on its title folds it. « À venir » lists the charges, each ticked to
 * be settled ahead or not (an unticked one fades and is struck).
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
  // Everything shown (the list the owner liked), each block foldable.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set())
  const toggle = (key: string) =>
    setClosed((before) => {
      const next = new Set(before)
      if (!next.delete(key)) next.add(key)
      return next
    })
  return (
    <div className="space-y-2">
      {blocksOf(recap, name).map((block) => (
        <BlockCard
          key={block.key}
          title={block.title}
          cents={block.cents}
          open={!closed.has(block.key)}
          onToggle={() => toggle(block.key)}
        >
          {block.lines.map((line) => (
            <Line key={line.key} line={line} cents={block.sign * line.cents} />
          ))}
        </BlockCard>
      ))}
      {recap.coming.length > 0 && (
        <BlockCard
          title="À venir"
          cents={recap.tickedCents}
          open={!closed.has('coming')}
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

/** A block: its own card, the sum on the title's line, the lines folded. */
function BlockCard({
  title,
  cents,
  open,
  onToggle,
  children,
}: {
  title: string
  cents: number
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="glass-card rounded-[1.1rem] px-3">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex min-h-13 w-full items-center gap-2 text-left"
      >
        <span aria-hidden className={LEAD}>
          <ChevronDownIcon
            className={cn(
              'text-muted-foreground size-4 transition-transform',
              open && 'rotate-180',
            )}
          />
        </span>
        <span className="min-w-0 flex-1 text-sm leading-tight font-semibold">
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
            on ? 'bg-primary text-primary-foreground' : 'glass-bar',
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
      <span aria-hidden className={LEAD} />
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
      <IconDisc
        color={line.color}
        monogram={line.name}
        size="sm"
        tone="tint"
        className={cn(dim && 'opacity-45')}
      />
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
    </>
  )
}

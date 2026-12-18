import {
  AnswerFigure,
  CategoryIcon,
  formatWholeEuros,
  IconDisc,
  ItemRow,
  Meter,
} from '@capi/ui'
import { Link } from '@tanstack/react-router'
import {
  CircleHelpIcon,
  HouseIcon,
  PiggyBankIcon,
  RepeatIcon,
  ShoppingCartIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type {
  MoneyFlowBlockDto,
  MoneyFlowBlockKey,
  MoneyFlowDto,
  MoneyFlowPartDto,
} from '#/api/types.gen'
import { FlowPreview } from './FlowPreview'
import { BLOCK_LOOKS, partName, SOURCE_LOOKS } from './blocks'

/*
 * « Où va l'argent » as cards (owner's « A · Une carte par bloc »,
 * 2026-12-18, replacing the ribbons of #998 / #1047): the money in as the
 * page's figure, one bar of where it went, then one card per block (its
 * share, its amount) opening the block's own page, drawn the same way with
 * its categories.
 */

export const BLOCK_ICONS: Record<MoneyFlowBlockKey, LucideIcon> = {
  fixed: HouseIcon,
  subscriptions: RepeatIcon,
  saved: PiggyBankIcon,
  everyday: ShoppingCartIcon,
  left: WalletIcon,
}

const share = (cents: number, total: number) =>
  total > 0 ? `${Math.round((cents / total) * 100)} %` : undefined

/** The month: money in, then a card per block. */
export function MonthFlowCards({ data }: { data: MoneyFlowDto }) {
  const [main, ...others] = data.sources
  const total = data.blocks.reduce((sum, b) => sum + b.amountCents, 0)
  return (
    <div className="space-y-4">
      <AnswerFigure
        label={SOURCE_LOOKS[main.key].name}
        value={formatWholeEuros(main.amountCents)}
      >
        {others.length > 0 && (
          <p className="text-muted-foreground -mt-2 text-sm">
            {others
              .map(
                (s) =>
                  `+ ${formatWholeEuros(s.amountCents)} ${s.key === 'reserves' ? 'pris en réserve' : 'pris sur le compte'}`,
              )
              .join(' · ')}
          </p>
        )}
      </AnswerFigure>
      <FlowPreview data={data} />
      <ul className="space-y-2">
        {data.blocks.map((block) => (
          <li key={block.key}>
            <BlockCard block={block} total={total} month={data.month} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function BlockCard({
  block,
  total,
  month,
}: {
  block: MoneyFlowBlockDto
  total: number
  month: string
}) {
  const look = BLOCK_LOOKS[block.key]
  const Icon = BLOCK_ICONS[block.key]
  return (
    <ItemRow
      asChild
      variant="card"
      leading={
        <IconDisc color={look.color} tone="tint" size="lg">
          <Icon />
        </IconDisc>
      }
      title={look.name}
      subtitle={share(block.amountCents, total)}
      amount={formatWholeEuros(block.amountCents)}
    >
      <Link
        to="/money-flow/$block"
        params={{ block: block.key }}
        search={{ month }}
      />
    </ItemRow>
  )
}

/**
 * A block's page: its total, then a card per category, biggest first, each
 * filled with its category's colour as far as its share of the biggest
 * (owner's « B · Rangées vives », 2026-12-18: the bar cut in ten small
 * pieces read badly), like the dashboard's budget rows.
 */
export function BlockFlowCards({ block }: { block: MoneyFlowBlockDto }) {
  const look = BLOCK_LOOKS[block.key]
  const parts = [...block.parts].sort((a, b) => b.amountCents - a.amountCents)
  const biggest = parts[0]?.amountCents ?? 0
  return (
    <div className="space-y-4">
      <AnswerFigure
        label={look.name}
        value={formatWholeEuros(block.amountCents)}
      />
      <ul className="space-y-2">
        {parts.map((part) => (
          <li key={part.key}>
            <VividPartRow
              part={part}
              color={part.color ?? look.color}
              fill={biggest > 0 ? part.amountCents / biggest : 0}
              share={share(part.amountCents, block.amountCents)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

function VividPartRow({
  part,
  color,
  fill,
  share: shareText,
}: {
  part: MoneyFlowPartDto
  color: string
  fill: number
  share: string | undefined
}) {
  const name = partName(part)
  const amount = formatWholeEuros(part.amountCents)
  return (
    <div className="glass-card relative isolate flex min-h-11 items-center gap-2 rounded-2xl py-3 pr-3.5 pl-2">
      <Meter
        variant="backdrop"
        label={name}
        valueText={shareText ? `${amount}, ${shareText}` : amount}
        value={fill}
        max={1}
        color={color}
      />
      {/* On the tint, the icon sits on a white disc of its own. */}
      <span className="bg-card relative grid size-[32px] shrink-0 place-items-center rounded-full">
        <CategoryIcon
          icon={part.icon}
          color={color}
          fallback={part.icon === null ? CircleHelpIcon : undefined}
          className="size-[32px] rounded-full [&_svg]:size-[16px]"
        />
      </span>
      <span className="relative min-w-0 flex-1 truncate text-sm font-semibold">
        {name}
      </span>
      <span className="relative shrink-0 text-sm font-bold whitespace-nowrap tabular-nums">
        {amount}
      </span>
    </div>
  )
}

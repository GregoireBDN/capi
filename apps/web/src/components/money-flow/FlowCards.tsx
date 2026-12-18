import {
  AnswerFigure,
  CategoryIcon,
  formatWholeEuros,
  IconDisc,
  ItemRow,
  SplitBar,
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
} from '#/api/types.gen'
import { BLOCK_LOOKS, partName, SOURCE_LOOKS } from './blocks'

/*
 * « Où va l'argent » as cards (owner's « A · Une carte par bloc »,
 * 2026-12-18, replacing the ribbons of #998 / #1047): the money in as the
 * page's figure, one bar of where it went, then one card per block (its
 * share, its amount) opening the block's own page, drawn the same way with
 * its categories.
 */

const BLOCK_ICONS: Record<MoneyFlowBlockKey, LucideIcon> = {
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
        <SplitBar
          label="Où va l'argent du mois"
          size="lg"
          parts={data.blocks.map((b) => ({
            key: b.key,
            value: b.amountCents,
            color: BLOCK_LOOKS[b.key].color,
          }))}
        />
      </AnswerFigure>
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

/** A block's page: its total, then a card per category. */
export function BlockFlowCards({ block }: { block: MoneyFlowBlockDto }) {
  const look = BLOCK_LOOKS[block.key]
  return (
    <div className="space-y-4">
      <AnswerFigure
        label={look.name}
        value={formatWholeEuros(block.amountCents)}
      >
        <SplitBar
          label={look.name}
          size="lg"
          parts={block.parts.map((part) => ({
            key: part.key,
            value: part.amountCents,
            color: part.color ?? look.color,
          }))}
        />
      </AnswerFigure>
      <ul className="space-y-2">
        {block.parts.map((part) => (
          <li key={part.key}>
            <ItemRow
              variant="card"
              leading={
                <CategoryIcon
                  icon={part.icon}
                  color={part.color ?? look.color}
                  fallback={part.icon === null ? CircleHelpIcon : undefined}
                />
              }
              title={partName(part)}
              subtitle={share(part.amountCents, block.amountCents)}
              amount={formatWholeEuros(part.amountCents)}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}

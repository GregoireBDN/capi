import { AnswerFigure, CategoryIcon, formatWholeEuros } from '@capi/ui'
import { CircleHelpIcon } from 'lucide-react'
import type {
  MoneyFlowBlockDto,
  MoneyFlowDto,
  MoneyFlowPartDto,
} from '#/api/types.gen'
import { OnFillDisc, VividCard } from '#/components/shared'
import { FlowChart } from './FlowChart'
import { FlowDiagram } from './FlowDiagram'
import { FlowPictureKey, itemsOf } from './FlowPicture'
import {
  FLOW_TITLE,
  flowShare as share,
  partName,
  sortedParts,
  takenNote,
} from '@capi/shared/money-flow'
import { BLOCK_LOOKS, SOURCE_LOOKS } from './blocks'

/**
 * The month (#1552, the owner's « Schéma en cartes »): money in, then the
 * flow, upright with a card per block on a phone, whole on a computer.
 */
export function MonthFlowCards({ data }: { data: MoneyFlowDto }) {
  const [main, ...others] = data.sources
  return (
    <div className="space-y-4">
      <AnswerFigure
        label={SOURCE_LOOKS[main.key].name}
        value={formatWholeEuros(main.amountCents)}
      >
        {others.length > 0 && (
          <p className="text-muted-foreground -mt-2 text-sm">
            {takenNote(others)}
          </p>
        )}
      </AnswerFigure>
      <div className="lg:hidden">
        <FlowDiagram data={data} />
      </div>
      <div className="card-surface rounded-card hidden p-5 lg:block">
        <FlowChart label={FLOW_TITLE} month={data.month} {...itemsOf(data)} />
      </div>
      <FlowPictureKey data={data} />
    </div>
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
  const { parts, biggest } = sortedParts(block.parts)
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
    <VividCard
      value={fill}
      color={color}
      label={name}
      valueText={shareText ? `${amount}, ${shareText}` : amount}
      className="flex min-h-11 items-center gap-2 py-3 pr-3.5 pl-2"
    >
      <OnFillDisc className="size-[32px]">
        <CategoryIcon
          icon={part.icon}
          color={color}
          fallback={part.icon === null ? CircleHelpIcon : undefined}
          className="size-[32px] rounded-full [&_svg]:size-[16px]"
        />
      </OnFillDisc>
      <span className="relative min-w-0 flex-1 truncate text-sm font-semibold">
        {name}
      </span>
      <span className="relative shrink-0 text-sm font-bold whitespace-nowrap tabular-nums">
        {amount}
      </span>
    </VividCard>
  )
}

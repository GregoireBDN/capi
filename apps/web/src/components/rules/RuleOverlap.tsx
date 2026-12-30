import { categoryIconComponent, cn, textOn } from '@capi/ui'
import { CheckIcon, TagIcon } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { CategoryDto } from '#/api/types.gen'
import {
  OVERLAP_WORDS,
  overlapCount,
  overlapSentence,
  quoted,
} from '@capi/shared/rules'
import type { NamedRule } from '@capi/shared/rules'

/** A rule whose category is gone, or has no colour. */
const NO_COLOR = 'var(--muted-foreground)'

/**
 * Two rules that catch the same transactions (#1782, « À départager »), one
 * card: how many they share, then the two side by side, each its word over
 * its category. The one that wins is filled with its category's colour and
 * ticked, the other pale: a tap on it makes it win. On the page of the
 * overlaps and in the editor.
 */
export function RuleOverlap({
  winner,
  loser,
  count,
  categories,
  pending = false,
  disabled = false,
  onPrefer,
}: {
  winner: NamedRule
  loser: NamedRule
  count: number
  categories: readonly CategoryDto[]
  pending?: boolean
  disabled?: boolean
  /** Makes the loser win; none, its tile is not a key. */
  onPrefer?: () => void
}) {
  return (
    <li className="card-surface rounded-card space-y-2.5 p-3">
      <p className="sr-only">
        {overlapSentence({ winner, loser, count }, categories)}
      </p>
      <p aria-hidden className="px-0.5 text-sm leading-tight">
        <span className="font-semibold tabular-nums">
          {overlapCount(count)}
        </span>{' '}
        <span className="text-muted-foreground">{OVERLAP_WORDS}</span>
      </p>
      <div className="grid grid-cols-2 items-stretch gap-2">
        <OverlapTile rule={winner} categories={categories} wins />
        <OverlapTile
          rule={loser}
          categories={categories}
          pending={pending}
          disabled={disabled}
          onPick={onPrefer}
        />
      </div>
    </li>
  )
}

const TILE =
  'flex min-h-[4.25rem] min-w-0 flex-col justify-between gap-2 rounded-xl p-2.5 text-left'

/** A rule of an overlap: its word over its category, filled when it wins. */
function OverlapTile({
  rule,
  categories,
  wins = false,
  pending = false,
  disabled = false,
  onPick,
}: {
  rule: NamedRule
  categories: readonly CategoryDto[]
  wins?: boolean
  pending?: boolean
  disabled?: boolean
  onPick?: () => void
}) {
  const category = categories.find((c) => c.id === rule.categoryId)
  const color = category?.color ?? NO_COLOR
  const Glyph = categoryIconComponent(category?.icon ?? null, TagIcon)
  const body = (
    <>
      <span className="flex items-start gap-1.5">
        <span className="min-w-0 flex-1 leading-tight font-semibold break-words">
          {rule.labelPattern}
        </span>
        {wins && (
          <span
            aria-hidden
            style={{ color }}
            className="grid size-[1.1rem] shrink-0 place-items-center rounded-full bg-white"
          >
            <CheckIcon className="size-[0.7rem]" strokeWidth={3.5} />
          </span>
        )}
      </span>
      <span className="flex items-center gap-1.5 text-xs leading-tight">
        <Glyph aria-hidden className="size-[0.9rem] shrink-0" />
        <span className="min-w-0 break-words hyphens-auto">
          {category?.name ?? 'Catégorie inconnue'}
        </span>
      </span>
    </>
  )
  if (wins)
    return (
      <div
        aria-hidden
        style={{ backgroundColor: color, color: textOn(color) }}
        className={TILE}
      >
        {body}
      </div>
    )
  const pale = { '--fill': color } as CSSProperties
  if (!onPick)
    return (
      <div aria-hidden style={pale} className={cn(TILE, 'flat-fill')}>
        {body}
      </div>
    )
  return (
    <button
      type="button"
      aria-label={`Faire gagner ${quoted(rule.labelPattern)}`}
      aria-busy={pending || undefined}
      disabled={disabled}
      onClick={onPick}
      style={pale}
      className={cn(
        TILE,
        'flat-fill focus-visible:ring-ring/50 outline-none transition-opacity focus-visible:ring-[3px] disabled:opacity-60',
        pending && 'animate-pulse motion-reduce:animate-none',
      )}
    >
      {body}
    </button>
  )
}

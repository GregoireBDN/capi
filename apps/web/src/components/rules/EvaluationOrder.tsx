import { Button, CategoryIcon, cn } from '@capi/ui'
import {
  ChevronDownIcon,
  ListOrderedIcon,
  WandSparklesIcon,
} from 'lucide-react'
import { useId } from 'react'
import type { CategorizationRuleDto, CategoryDto } from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
import { priorityText } from '@capi/shared/rule-form'
import { MATCH_TYPE_LABELS } from '@capi/shared/rules'
import {
  ArrangeLine,
  MoveCover,
  TREMBLING,
  useArrange,
} from '#/components/shared'
import { useDragOrder } from './use-drag-order'

/**
 * « Avancé », folded at the end of the page (#299, the owner's « A. Liste
 * numérotée »): the rules in evaluation order, each its own white card on
 * one line as in the app (`RankedRule`, the owner, 2027-01-01) that
 * opens the rule, whose priority changes the order. No grip (the owner,
 * 2027-01-01): the round key, or a pointer held on a row, makes the rows
 * tremble; one dragged elsewhere (or ↑ / ↓ on it) sets the fewest priorities giving that order; then « Réappliquer
 * toutes les règles ».
 */
export function EvaluationOrder({
  rules,
  categories,
  applying,
  onApply,
  onEdit,
  onReorder,
  reordering,
}: {
  rules: readonly CategorizationRuleDto[]
  categories: readonly CategoryDto[]
  applying: boolean
  onApply: () => void
  onEdit: (rule: CategorizationRuleDto) => void
  /** The rule ids in their new order, once one was dragged elsewhere. */
  onReorder: (ids: string[]) => void
  /** A new order is being saved: the rows wait. */
  reordering: boolean
}) {
  const hintId = useId()
  const ids = rules.map((rule) => rule.id)
  const order = useDragOrder(ids, onReorder, reordering)
  const arrange = useArrange()
  return (
    <details className="group min-w-0">
      <summary className="card-surface rounded-card focus-visible:ring-ring/50 flex min-h-14 cursor-pointer list-none items-center gap-3 px-3 py-2 outline-none focus-visible:ring-[3px] [&::-webkit-details-marker]:hidden">
        <span
          aria-hidden
          className="bg-chart-5/15 text-chart-5 grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        >
          <ListOrderedIcon />
        </span>
        <span className="min-w-0 flex-1">
          <h2 className="font-medium">Avancé</h2>
          <span className="text-muted-foreground block text-sm">
            Ordre des {plural(rules.length, 'règle', 'règles')}
          </span>
        </span>
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground mr-1 size-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>

      <div className="space-y-2 pt-2">
        {rules.length > 1 && (
          <ArrangeLine
            id={hintId}
            on={arrange.arranging}
            onChange={arrange.setArranging}
          />
        )}
        <ol
          aria-label="Ordre d’évaluation"
          className="space-y-2"
          {...arrange.hold}
        >
          {rules.map((rule) => {
            const category = categories.find((c) => c.id === rule.categoryId)
            const row = order.rowProps(rule.id)
            return (
              <li
                key={rule.id}
                ref={row.ref}
                style={row.style}
                className={cn(
                  'card-surface relative flex items-center rounded-full select-none [-webkit-touch-callout:none] even:[animation-direction:alternate-reverse]',
                  arrange.arranging && TREMBLING,
                  row.dragging && 'shadow-glass-lg z-10 animate-none',
                  row.moving &&
                    'transition-transform duration-150 motion-reduce:transition-none',
                )}
              >
                {arrange.arranging && (
                  <MoveCover
                    label={`Déplacer « ${rule.labelPattern} », rang ${rule.rank + 1}`}
                    aria-describedby={hintId}
                    lifted={row.dragging}
                    {...order.handleProps(rule.id)}
                    className="disabled:cursor-default"
                  />
                )}
                <RankedRule
                  rule={rule}
                  category={category}
                  onEdit={() => onEdit(rule)}
                />
              </li>
            )
          })}
        </ol>
        <Button
          variant="secondary"
          ghost
          className="w-full"
          loading={applying}
          iconStart={<WandSparklesIcon />}
          onClick={onApply}
        >
          Réappliquer toutes les règles
        </Button>
      </div>
    </details>
  )
}

/**
 * A rule in the order, as in the app: its rank, its text, a set priority,
 * its category's icon, on one line. It opens the rule.
 */
function RankedRule({
  rule,
  category,
  onEdit,
}: {
  rule: CategorizationRuleDto
  category: CategoryDto | undefined
  onEdit: () => void
}) {
  return (
    <button
      type="button"
      onClick={onEdit}
      aria-label={`${rule.rank + 1}. ${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} » → ${category?.name ?? 'catégorie inconnue'}${rule.enabled ? '' : ', désactivée'}`}
      className="focus-visible:ring-ring/50 flex min-h-[2.9rem] min-w-0 flex-1 items-center gap-2.5 rounded-full py-1.5 pr-2.5 pl-4 text-left outline-none focus-visible:ring-[3px]"
    >
      <span
        aria-hidden
        className="text-muted-foreground min-w-5 text-sm tabular-nums"
      >
        {rule.rank + 1}
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate font-medium',
          rule.matchType === 'regex' && 'font-mono text-sm',
          !rule.enabled && 'text-muted-foreground',
        )}
      >
        {rule.labelPattern}
      </span>
      {rule.priority !== 0 && (
        <span className="text-primary text-sm font-semibold tabular-nums">
          {priorityText(rule.priority)}
        </span>
      )}
      {category && (
        <CategoryIcon icon={category.icon} color={category.color} size="sm" />
      )}
    </button>
  )
}

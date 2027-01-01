import { Badge, Button, Card, CategoryIcon, cn } from '@capi/ui'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  WandSparklesIcon,
} from 'lucide-react'
import { useId } from 'react'
import type { CategorizationRuleDto, CategoryDto } from '#/api/types.gen'
import { plural } from '@capi/shared/plural'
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
 * numérotée »): the rules in evaluation order, each a row like the rule
 * list (its rank, the text, its category, a priority badge when set) that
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
    <Card size="sm" className="min-w-0 gap-0 py-0">
      <details className="group">
        <summary className="hover:bg-glass-fill focus-visible:ring-ring/50 flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2 outline-none focus-visible:ring-[3px] focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
          <span className="min-w-0 flex-1">
            <h2 className="font-semibold">Avancé</h2>
            <span className="text-muted-foreground block text-xs">
              Ordre des {plural(rules.length, 'règle', 'règles')}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="text-muted-foreground size-[0.8rem] shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>

        <div>
          {rules.length > 1 && (
            <div className="px-3 pb-1">
              <ArrangeLine
                id={hintId}
                on={arrange.arranging}
                onChange={arrange.setArranging}
              />
            </div>
          )}
          <ol
            aria-label="Ordre d’évaluation"
            className="space-y-1"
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
                    'bg-card relative flex items-center select-none [-webkit-touch-callout:none] even:[animation-direction:alternate-reverse]',
                    arrange.arranging && TREMBLING,
                    row.dragging &&
                      'z-10 animate-none rounded-lg shadow-glass-lg',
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
                  <button
                    type="button"
                    onClick={() => onEdit(rule)}
                    aria-label={`${rule.rank + 1}. ${MATCH_TYPE_LABELS[rule.matchType]} « ${rule.labelPattern} » → ${category?.name ?? 'catégorie inconnue'}`}
                    className="hover:bg-glass-fill focus-visible:ring-ring/50 flex min-h-11 min-w-0 flex-1 items-center gap-3 py-2 pr-4 pl-4 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-inset"
                  >
                    <span
                      aria-hidden
                      className="bg-glass-fill text-muted-foreground inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums"
                    >
                      {rule.rank + 1}
                    </span>
                    <span className="min-w-0 flex-1 space-y-0.5">
                      <span
                        className={cn(
                          'block text-sm font-medium break-words',
                          rule.matchType === 'regex' && 'font-mono text-xs',
                          !rule.enabled && 'text-muted-foreground',
                        )}
                      >
                        {rule.labelPattern}
                      </span>
                      <span className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                        {/* Icon and name stay on one line. */}
                        <span className="flex max-w-full min-w-0 items-center gap-1.5">
                          {category && (
                            <CategoryIcon
                              icon={category.icon}
                              color={category.color}
                              size="sm"
                            />
                          )}
                          <span className="truncate">
                            {category?.name ?? 'Catégorie inconnue'}
                          </span>
                        </span>
                        {rule.priority !== 0 && (
                          <Badge variant="info" outline>
                            priorité {rule.priority > 0 ? '+' : ''}
                            {rule.priority}
                          </Badge>
                        )}
                        {!rule.enabled && (
                          <Badge variant="secondary" outline>
                            Désactivée
                          </Badge>
                        )}
                      </span>
                    </span>
                    <ChevronRightIcon
                      aria-hidden
                      className="text-muted-foreground size-[0.8rem] shrink-0"
                    />
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="p-4">
            <Button
              variant="secondary"
              outline
              className="w-full"
              loading={applying}
              iconStart={<WandSparklesIcon />}
              onClick={onApply}
            >
              Réappliquer toutes les règles
            </Button>
          </div>
        </div>
      </details>
    </Card>
  )
}

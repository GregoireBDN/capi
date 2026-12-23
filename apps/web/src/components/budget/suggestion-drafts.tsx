import { CategoryIcon, Checkbox } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { CategoryIcon as CategoryIconName } from '#/api/types.gen'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '@capi/shared/amounts'
import { AmountField } from '#/components/amount'
import { budgetErrorMessage } from './errors'
import { afterBudgetsChanged, saveBudget } from './queries'

/** One proposed line of « Préparer le budget » or « Proposer les revenus ». */
export interface SuggestedLine {
  categoryId: string
  name: string
  icon: CategoryIconName | null
  color: string | null
  suggestedCents: number
}

interface Draft {
  accepted: boolean
  amount: string
}

const UNTICKED: Draft = { accepted: false, amount: '' }

interface SuggestionDraftsOptions<T extends SuggestedLine> {
  /** The proposals, once loaded. */
  items: readonly T[] | undefined
  /** Month the accepted lines apply from. */
  month: string
  /** Whether a line starts ticked. */
  preticked: (item: T) => boolean
  /** The toast once saved (« 2 budgets enregistrés »). */
  savedText: (count: number) => string
  /** Called once everything is saved. */
  onSaved: () => void
}

/**
 * The ticks and amounts of a suggestions sheet, and the save of the ticked
 * lines, one budget at a time (a handful of requests, under the rate
 * limit).
 */
export function useSuggestionDrafts<T extends SuggestedLine>({
  items,
  month,
  preticked,
  savedText,
  onSaved,
}: SuggestionDraftsOptions<T>) {
  const queryClient = useQueryClient()
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({})

  useEffect(() => {
    if (!items) return
    setDrafts(
      Object.fromEntries(
        items.map((item) => [
          item.categoryId,
          {
            accepted: preticked(item),
            amount: centsToInput(item.suggestedCents),
          },
        ]),
      ),
    )
    // `preticked` is a fixed rule of the sheet: only new items reset.
  }, [items])

  const draftOf = (categoryId: string) => drafts[categoryId] ?? UNTICKED
  const accepted = (items ?? []).filter(
    (item) => draftOf(item.categoryId).accepted,
  )
  const invalid = accepted.some(
    (item) => targetError(draftOf(item.categoryId).amount) !== null,
  )

  const apply = useMutation({
    mutationFn: async () => {
      for (const item of accepted) {
        await saveBudget(
          item.categoryId,
          month,
          parseEurosToCents(draftOf(item.categoryId).amount)!,
        )
      }
      return accepted.length
    },
    onSuccess: async (count) => {
      toast.success(savedText(count))
      onSaved()
      await afterBudgetsChanged(queryClient)
    },
    onError: async (error) => {
      toast.error(budgetErrorMessage(error))
      await afterBudgetsChanged(queryClient)
    },
  })

  function update(categoryId: string, change: Partial<Draft>) {
    setDrafts((current) => ({
      ...current,
      [categoryId]: { ...(current[categoryId] ?? UNTICKED), ...change },
    }))
  }

  return { draftOf, accepted, invalid, update, apply }
}

interface SuggestionRowProps {
  item: SuggestedLine
  draft: Draft
  update: (categoryId: string, change: Partial<Draft>) => void
  /** Prefix of the checkbox id (`suggestion`). */
  idPrefix: string
  /** Word of the amount's label (« Objectif », « Prévu »). */
  amountLabel: string
  /** Where the amount comes from, under the line. */
  children: ReactNode
}

/** A proposed line: tick, category, amount, its source and its error. */
export function SuggestionRow({
  item,
  draft,
  update,
  idPrefix,
  amountLabel,
  children,
}: SuggestionRowProps) {
  const error = draft.accepted ? targetError(draft.amount) : null
  const checkboxId = `${idPrefix}-${item.categoryId}`
  return (
    <li className="space-y-1.5 py-3">
      <div className="flex items-center gap-3">
        <Checkbox
          id={checkboxId}
          checked={draft.accepted}
          onCheckedChange={(checked) =>
            update(item.categoryId, { accepted: checked === true })
          }
        />
        <label
          htmlFor={checkboxId}
          className="flex min-w-0 flex-1 items-center gap-2 text-sm font-medium"
        >
          <CategoryIcon icon={item.icon} color={item.color} size="sm" />
          <span className="truncate">{item.name}</span>
        </label>
        <AmountField
          groupClassName="w-28 shrink-0"
          aria-label={`${amountLabel} ${item.name}`}
          aria-invalid={error !== null}
          value={draft.amount}
          onValueChange={(typed) =>
            update(item.categoryId, { amount: typed, accepted: true })
          }
        />
      </div>
      {children}
      {error && <p className="text-destructive pl-8 text-xs">{error}</p>}
    </li>
  )
}

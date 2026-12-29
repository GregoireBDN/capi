import { Alert, AlertDescription, CategoryIcon, Checkbox } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { toast } from '#/lib/toast'
import { SUGGEST_MONTHS, planSince } from '@capi/shared/budget-plan'
import { formatBudgetAmount } from '@capi/shared/money'
import { plural } from '@capi/shared/plural'
import type { CategoryIcon as CategoryIconName } from '#/api/types.gen'
import { HalfFormSheet } from '#/components/sheets'
import { budgetErrorMessage } from './errors'
import {
  afterBudgetsChanged,
  fetchIncomeSuggestions,
  fetchSuggestions,
  saveBudget,
} from './queries'

/** One proposed line: a target, or a planned income. */
interface Proposed {
  categoryId: string
  name: string
  icon: CategoryIconName | null
  color: string | null
  suggestedCents: number
  /** The amount in effect, null when the line has none yet. */
  currentCents: number | null
}

interface ProposalsSheetProps {
  open: boolean
  onClose: () => void
  /** Month the kept lines apply from. */
  month: string
}

/**
 * « Proposer objectifs et revenus » (#1266, one panel where there were two;
 * the owner's « Avant puis après », 2026-12-24, as in the phone app): each
 * line shows the amount in effect then the proposed one, to tick; no bar,
 * no detail, nothing to type. Only the ticked lines are saved, from the
 * page's month on; a line without an amount yet starts ticked. An amount is
 * adjusted afterwards, on its line of the page. The panel opens once both
 * lists are read, so its height never changes.
 */
export function ProposalsSheet({ open, onClose, month }: ProposalsSheetProps) {
  const queryClient = useQueryClient()
  const targets = useQuery({
    queryKey: ['budgets', 'suggestions', month, SUGGEST_MONTHS],
    queryFn: () => fetchSuggestions(month),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    select: (data): Proposed[] =>
      data.items.map((item) => ({
        ...item,
        currentCents: item.currentTargetCents,
      })),
  })
  const incomes = useQuery({
    queryKey: ['budgets', 'income-suggestions', month],
    queryFn: () => fetchIncomeSuggestions(month),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
    select: (data): Proposed[] =>
      data.items.map((item) => ({
        ...item,
        currentCents: item.currentPlannedCents,
      })),
  })
  const read = !targets.isPending && !incomes.isPending
  const failure = targets.error ?? incomes.error

  const [ticked, setTicked] = useState<Record<string, boolean | undefined>>({})
  useEffect(() => {
    const lines = [...(targets.data ?? []), ...(incomes.data ?? [])]
    setTicked(
      Object.fromEntries(
        lines.map((line) => [line.categoryId, line.currentCents === null]),
      ),
    )
  }, [targets.data, incomes.data])
  const kept = [...(targets.data ?? []), ...(incomes.data ?? [])].filter(
    (line) => ticked[line.categoryId],
  )
  const nothing =
    read && !failure && !targets.data?.length && !incomes.data?.length

  const save = useMutation({
    mutationFn: async () => {
      // One at a time: a handful of requests, under the rate limit.
      for (const line of kept) {
        await saveBudget(line.categoryId, month, line.suggestedCents)
      }
      return kept.length
    },
    onSuccess: async (count) => {
      toast.success(
        plural(count, 'proposition enregistrée', 'propositions enregistrées'),
      )
      onClose()
      await afterBudgetsChanged(queryClient)
    },
    onError: async (error) => {
      toast.error(budgetErrorMessage(error))
      await afterBudgetsChanged(queryClient)
    },
  })

  const toggle = (categoryId: string) =>
    setTicked((now) => ({ ...now, [categoryId]: !now[categoryId] }))

  return (
    <HalfFormSheet
      open={open && read}
      onClose={onClose}
      title="Propositions"
      description="Les objectifs et les revenus proposés, à cocher pour les garder."
      disabled={kept.length === 0}
      loading={save.isPending}
      onSubmit={() => save.mutate()}
    >
      <p className="text-muted-foreground -mt-2 text-sm">{planSince(month)}</p>
      {failure && (
        <Alert variant="destructive">
          <AlertDescription>{budgetErrorMessage(failure)}</AlertDescription>
        </Alert>
      )}
      {nothing && (
        <p className="text-muted-foreground text-sm">Rien à proposer.</p>
      )}
      <ProposalList
        title="Objectifs"
        lines={targets.data}
        ticked={ticked}
        onToggle={toggle}
      />
      <ProposalList
        title="Revenus"
        lines={incomes.data}
        ticked={ticked}
        onToggle={toggle}
      />
    </HalfFormSheet>
  )
}

/** A section of the panel: its word, then its lines on one card. */
function ProposalList({
  title,
  lines,
  ticked,
  onToggle,
}: {
  title: string
  lines: readonly Proposed[] | undefined
  ticked: Record<string, boolean | undefined>
  onToggle: (categoryId: string) => void
}) {
  const titleId = useId()
  if (!lines?.length) return null
  return (
    <section aria-labelledby={titleId} className="space-y-1.5">
      <h3 id={titleId} className="text-muted-foreground px-1 text-sm">
        {title}
      </h3>
      <ul className="card-surface rounded-card px-3 py-1">
        {lines.map((line) => (
          <ProposalRow
            key={line.categoryId}
            line={line}
            kept={ticked[line.categoryId] ?? false}
            onToggle={() => onToggle(line.categoryId)}
          />
        ))}
      </ul>
    </section>
  )
}

/**
 * A proposed line: its tick, its category, the amount in effect in grey, an
 * arrow, the proposed one in bold. The whole row ticks.
 */
function ProposalRow({
  line,
  kept,
  onToggle,
}: {
  line: Proposed
  kept: boolean
  onToggle: () => void
}) {
  const id = useId()
  const proposed = formatBudgetAmount(line.suggestedCents)
  return (
    <li>
      <label
        htmlFor={id}
        className="flex min-h-[52px] cursor-pointer items-center gap-2 sm:gap-2.5"
      >
        <Checkbox
          id={id}
          aria-label={line.name}
          checked={kept}
          onCheckedChange={onToggle}
        />
        {/* A small phone keeps the room for the name. */}
        <span className="shrink-0 max-[359px]:hidden">
          <CategoryIcon icon={line.icon} color={line.color} size="sm" />
        </span>
        <span className="min-w-0 flex-1 truncate font-medium">{line.name}</span>
        {line.currentCents !== null && (
          <span className="text-muted-foreground shrink-0 text-xs whitespace-nowrap tabular-nums sm:text-sm">
            <span className="sr-only">aujourd’hui </span>
            {formatBudgetAmount(line.currentCents)}
            <span aria-hidden> →</span>
            <span className="sr-only">, proposé</span>
          </span>
        )}
        <span className="shrink-0 font-bold whitespace-nowrap tabular-nums">
          {proposed}
        </span>
      </label>
    </li>
  )
}

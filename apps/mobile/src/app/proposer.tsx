import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { HandCoins, Target } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { planSince } from '@capi/shared/budget-plan'
import { plural } from '@capi/shared/plural'
import type { BudgetPreparedDto, IncomeSuggestionDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { ProposalRow } from '#/budget/Proposal'
import type { Proposed } from '#/budget/Proposal'
import {
  incomeSuggestionsQuery,
  preparedQuery,
  sendBudget,
} from '#/budget/queries'
import { Loading } from '#/home/Quiet'
import { haptic } from '#/lib/haptics'
import { refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

/**
 * « Proposer les objectifs » (#999) and « Proposer les revenus » (#315), one
 * half panel (the owner's « Avant puis après », 2026-12-24): each line shows
 * the amount in effect then the proposed one, to tick; only the ticked ones
 * are saved, from the page's month on. A line without a plan yet starts
 * ticked. An amount is adjusted afterwards, on its line of the page.
 */
export default function Proposals() {
  const { kind, month } = useLocalSearchParams<{
    kind: string
    month: string
  }>()
  return kind === 'income' ? (
    <IncomeProposals month={month} />
  ) : (
    <TargetProposals month={month} />
  )
}

function TargetProposals({ month }: { month: string }) {
  const read = useQuery(preparedQuery(month))
  return (
    <Panel
      month={month}
      title="Objectifs proposés"
      read={read}
      items={read.data?.items}
      current={(item: BudgetPreparedDto) => item.currentTargetCents}
      one="budget"
      saved={['budget enregistré', 'budgets enregistrés']}
      empty={{ icon: Target, title: 'Pas assez de dépenses' }}
    />
  )
}

function IncomeProposals({ month }: { month: string }) {
  const read = useQuery(incomeSuggestionsQuery(month))
  return (
    <Panel
      month={month}
      title="Revenus proposés"
      read={read}
      items={read.data?.items}
      current={(item: IncomeSuggestionDto) => item.currentPlannedCents}
      one="revenu"
      saved={['revenu prévu enregistré', 'revenus prévus enregistrés']}
      empty={{ icon: HandCoins, title: 'Aucun revenu régulier confirmé' }}
    />
  )
}

function Panel<T extends Proposed>({
  month,
  title,
  read,
  items,
  current,
  one,
  saved,
  empty,
}: {
  month: string
  title: string
  read: {
    isPending: boolean
    isError: boolean
    isFetching: boolean
    error: unknown
    refetch: () => unknown
  }
  items: readonly T[] | undefined
  /** A line's amount in effect: without one, the line starts ticked. */
  current: (item: T) => number | null
  /** « budget », counted on the key: « Enregistrer 3 budgets ». */
  one: string
  /** The toast's words, for one and for several. */
  saved: [string, string]
  empty: Parameters<typeof EmptyState>[0]
}) {
  const theme = useTheme()
  const [ticked, setTicked] = useState<Record<string, boolean | undefined>>({})
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  useEffect(() => {
    if (!items) return
    setTicked(
      Object.fromEntries(
        items.map((item) => [item.categoryId, current(item) === null]),
      ),
    )
    // `current` is a fixed rule of the panel: only new items reset.
  }, [items])
  const kept = (items ?? []).filter((item) => ticked[item.categoryId])
  const letGo = useUnsaved(touched && !busy)

  async function save() {
    setBusy(true)
    setFailure(null)
    try {
      // One at a time: a handful of requests, under the rate limit.
      for (const item of kept) {
        await sendBudget({
          categoryId: item.categoryId,
          month,
          cents: item.suggestedCents,
        })
      }
      haptic.done()
      letGo()
      router.back()
      toast({ text: plural(kept.length, saved[0], saved[1]) })
    } catch (why) {
      haptic.refused()
      setFailure(saveFailure(why))
      setBusy(false)
    } finally {
      void refreshAll()
    }
  }

  return (
    <Sheet>
      <PanelPage title={title} foot={170}>
        <T size={16.5} color={theme.muted} style={{ marginTop: -10 }}>
          {planSince(month)}
        </T>
        {read.isPending && (
          <View style={{ gap: 10 }}>
            <Loading />
            <Loading />
            <Loading />
          </View>
        )}
        {read.isError && !items && (
          <LoadError
            error={read.error}
            busy={read.isFetching}
            onRetry={() => void read.refetch()}
          />
        )}
        {items?.length === 0 && <EmptyState {...empty} />}
        {items && items.length > 0 && (
          <Card style={{ paddingHorizontal: 12, paddingVertical: 4 }}>
            {items.map((item) => (
              <ProposalRow
                key={item.categoryId}
                item={item}
                kept={ticked[item.categoryId] ?? false}
                currentCents={current(item)}
                onToggle={() => {
                  setTouched(true)
                  setTicked((now) => ({
                    ...now,
                    [item.categoryId]: !now[item.categoryId],
                  }))
                }}
              />
            ))}
          </Card>
        )}
      </PanelPage>
      {items && items.length > 0 && (
        <SaveDock
          label={
            kept.length === 0
              ? 'Rien de coché'
              : `Enregistrer ${plural(kept.length, one)}`
          }
          busy={busy}
          disabled={kept.length === 0}
          onSave={() => void save()}
          above={
            failure && (
              <T
                size={16.5}
                color={theme.destructive}
                style={{ textAlign: 'center' }}
              >
                {failure}
              </T>
            )
          }
        />
      )}
    </Sheet>
  )
}

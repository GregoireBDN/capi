import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { HandCoins, Target } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import {
  centsToInput,
  parseEurosToCents,
  targetError,
} from '@capi/shared/amounts'
import { incomeSourceText, planSince } from '@capi/shared/budget-plan'
import { ofMonth } from '@capi/shared/calendar'
import { plural } from '@capi/shared/plural'
import type { BudgetPreparedDto, IncomeSuggestionDto } from '#/api/types.gen'
import { PanelPage } from '#/budget/PanelPage'
import { Prepared, ProposalRow } from '#/budget/Proposal'
import type { Kept, Proposed } from '#/budget/Proposal'
import {
  incomeSuggestionsQuery,
  preparedQuery,
  sendBudget,
} from '#/budget/queries'
import { Loading } from '#/home/Quiet'
import { haptic } from '#/lib/haptics'
import { refreshAll, useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { EmptyState } from '#/ui/EmptyState'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const DROPPED: Kept = { kept: false, amount: '' }

/**
 * « Proposer les objectifs » (#999) and « Proposer les revenus » (#315), one
 * half panel: each line to review, adjust and tick; only the ticked ones are
 * saved, from the page's month on. A line without a plan yet starts ticked.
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
  const isOn = useModules()
  const read = useQuery(preparedQuery(month))
  return (
    <Panel
      month={month}
      title={`Objectifs ${ofMonth(month)}`}
      read={read}
      items={read.data?.items}
      preticked={(item: BudgetPreparedDto) => item.currentTargetCents === null}
      amountLabel="Objectif"
      one="budget"
      saved={['budget enregistré', 'budgets enregistrés']}
      empty={{ icon: Target, title: 'Pas assez de dépenses' }}
      under={(item) => <Prepared item={item} charges={isOn('subscriptions')} />}
    />
  )
}

function IncomeProposals({ month }: { month: string }) {
  const theme = useTheme()
  const read = useQuery(incomeSuggestionsQuery(month))
  return (
    <Panel
      month={month}
      title="Proposer les revenus"
      read={read}
      items={read.data?.items}
      preticked={(item: IncomeSuggestionDto) =>
        item.currentPlannedCents === null
      }
      amountLabel="Prévu"
      one="revenu"
      saved={['revenu prévu enregistré', 'revenus prévus enregistrés']}
      empty={{ icon: HandCoins, title: 'Aucun revenu régulier confirmé' }}
      under={(item) => (
        <T size={15.5} color={theme.muted} numberOfLines={2}>
          {incomeSourceText(item)}
        </T>
      )}
    />
  )
}

function Panel<T extends Proposed>({
  month,
  title,
  read,
  items,
  preticked,
  amountLabel,
  one,
  saved,
  empty,
  under,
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
  /** Whether a line starts ticked. */
  preticked: (item: T) => boolean
  amountLabel: string
  /** « budget », counted on the key: « Enregistrer 3 budgets ». */
  one: string
  /** The toast's words, for one and for several. */
  saved: [string, string]
  empty: Parameters<typeof EmptyState>[0]
  /** Where a line's amount comes from. */
  under: (item: T) => ReactNode
}) {
  const theme = useTheme()
  const [drafts, setDrafts] = useState<Record<string, Kept | undefined>>({})
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  useEffect(() => {
    if (!items) return
    setDrafts(
      Object.fromEntries(
        items.map((item) => [
          item.categoryId,
          { kept: preticked(item), amount: centsToInput(item.suggestedCents) },
        ]),
      ),
    )
    // `preticked` is a fixed rule of the panel: only new items reset.
  }, [items])
  const draftOf = (item: T) => drafts[item.categoryId] ?? DROPPED
  const kept = (items ?? []).filter((item) => draftOf(item).kept)
  const invalid = kept.some((item) => targetError(draftOf(item).amount))
  const letGo = useUnsaved(touched && !busy)

  async function save() {
    setBusy(true)
    setFailure(null)
    try {
      // One at a time: a handful of requests, under the rate limit.
      for (const item of kept) {
        const cents = parseEurosToCents(draftOf(item).amount)
        if (cents !== null)
          await sendBudget({ categoryId: item.categoryId, month, cents })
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
                draft={draftOf(item)}
                amountLabel={amountLabel}
                onChange={(change) => {
                  setTouched(true)
                  setDrafts((current) => ({
                    ...current,
                    [item.categoryId]: {
                      ...(current[item.categoryId] ?? DROPPED),
                      ...change,
                    },
                  }))
                }}
              >
                {under(item)}
              </ProposalRow>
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
          disabled={kept.length === 0 || invalid}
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

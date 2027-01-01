import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { FileUp, Repeat, ScanSearch } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import type { ComponentRef, RefObject } from 'react'
import type { ScrollView } from 'react-native'
import { ActivityIndicator, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { plural } from '@capi/shared/plural'
import { groupItems } from '@capi/shared/recurring'
import type { RecurringGroups } from '@capi/shared/recurring'
import {
  dueRenewals,
  payingAccounts,
  recurringParts,
} from '@capi/shared/recurring-page'
import type { RecurringPart } from '@capi/shared/recurring-page'
import { yearAhead } from '@capi/shared/year-ahead'
import type { YearAhead } from '@capi/shared/year-ahead'
import type { RecurringItemDto, UnfollowedExpenseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useHeadLine } from '#/lib/head-figure'
import { accountsQuery } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Gated } from '#/nav/Gated'
import { PageEnd } from '#/nav/PageEnd'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import {
  detectItems,
  itemsQuery,
  unfollowedQuery,
} from '#/subscriptions/queries'
import {
  Debits,
  PutAway,
  Renewals,
  Suggestions,
} from '#/subscriptions/Sections'
import { FoldCard } from '#/subscriptions/SectionCards'
import { SECTIONS } from '#/subscriptions/sections'
import { Summary } from '#/subscriptions/Summary'
import { Unfollowed } from '#/subscriptions/Unfollowed'
import { YearLines } from '#/subscriptions/YearLines'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { toast, toastFailed } from '#/ui/Toast'
import { radii } from '#/lib/tokens'

/** Which list of `groupItems` each debit section shows. */
const DEBITS = [
  { key: 'subscriptions', section: SECTIONS.subscription },
  { key: 'fixed', section: SECTIONS.fixed },
  { key: 'variable', section: SECTIONS.variable },
] as const

/** Looks for series, by the key or by itself on an empty page. */
function useSearch() {
  const [busy, setBusy] = useState(false)
  async function search(automatic: boolean) {
    setBusy(true)
    try {
      const { createdCount } = await detectItems()
      if (automatic && createdCount === 0) return
      haptic.done()
      toast({
        tone: createdCount > 0 ? 'done' : 'info',
        text:
          createdCount > 0
            ? plural(
                createdCount,
                'nouvelle suggestion',
                'nouvelles suggestions',
              )
            : 'Aucune nouvelle suggestion',
      })
    } catch (failure) {
      if (automatic) return
      haptic.refused()
      toastFailed(saveFailure(failure))
    } finally {
      setBusy(false)
    }
  }
  return { busy, search }
}

/**
 * Abonnements (#545, #1218): the recurring series found in the operations,
 * reviewed by the owner: what they cost a month, what waits for a decision
 * behind one row, a list per section, the year ahead, what is put away
 * (#1878). `?account=` keeps one account's (#1277).
 */
function Subscriptions() {
  const theme = useTheme()
  const { account } = useLocalSearchParams<{ account?: string }>()
  const today = currentDay()
  const list = useQuery(itemsQuery)
  const accounts = useQuery({ ...accountsQuery, enabled: Boolean(account) })
  const { busy, search } = useSearch()
  const loose = useQuery(unfollowedQuery)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)

  const items = (list.data ?? []).filter(
    (item) => !account || item.accountId === account,
  )
  const groups = list.data ? groupItems(items) : null
  const nothing =
    groups !== null &&
    !Object.values(groups).some((group: RecurringItemDto[]) => group.length > 0)
  const empty = nothing && !account

  // Nothing found yet: look once, without waiting for the key.
  const looked = useRef(false)
  useEffect(() => {
    if (!empty || looked.current) return
    looked.current = true
    void search(true)
  }, [empty, search])

  if (list.isError && !list.data)
    return (
      <LoadError
        error={list.error}
        busy={list.isFetching}
        onRetry={() => void list.refetch()}
      />
    )

  const open = (item: RecurringItemDto, on?: 'decision') => {
    haptic.open()
    router.push({
      pathname: '/abonnement',
      params: on ? { id: item.id, on } : { id: item.id },
    })
  }
  const header = (
    <PageHeader
      title="Abonnements"
      subtitle={accounts.data?.find(({ id }) => id === account)?.name}
      icon={Repeat}
      back={{ label: 'Menu', href: '/menu' }}
      main={{
        label: 'Ajouter un abonnement',
        onPress: () => {
          haptic.open()
          router.push('/offre')
        },
      }}
    />
  )
  if (!groups)
    return (
      <Screen>
        {header}
        <View
          accessibilityLabel="Chargement"
          style={{
            height: 230,
            borderRadius: radii.card,
            backgroundColor: theme.skeleton,
          }}
        />
      </Screen>
    )
  if (nothing)
    return (
      <Screen>
        {header}
        <Nothing
          account={account}
          busy={busy}
          onSearch={() => void search(false)}
        />
      </Screen>
    )
  return (
    <Screen scroll={scroll}>
      {header}
      <Found
        groups={groups}
        items={items}
        unfollowed={(loose.data ?? []).filter(
          (expense) => !account || expense.accountId === account,
        )}
        year={account ? null : yearAhead(list.data ?? [], today)}
        today={today}
        scroll={scroll}
        onOpen={open}
      />
      <PageEnd>
        <Button
          kind="card"
          icon={ScanSearch}
          label="Relancer la recherche"
          busy={busy}
          onPress={() => void search(false)}
        />
      </PageEnd>
    </Screen>
  )
}

/** Nothing to show: on this account, while the search runs, or at all. */
function Nothing({
  account,
  busy,
  onSearch,
}: {
  account: string | undefined
  busy: boolean
  onSearch: () => void
}) {
  const theme = useTheme()
  if (account)
    return (
      <EmptyState
        icon={Repeat}
        color={theme.primary}
        title="Rien sur ce compte"
      >
        <Button
          label="Tous les abonnements"
          onPress={() => router.setParams({ account: undefined })}
        />
      </EmptyState>
    )
  if (busy)
    return (
      <EmptyState
        icon={Repeat}
        color={theme.primary}
        title="Recherche en cours…"
      >
        <ActivityIndicator color={theme.primary} />
      </EmptyState>
    )
  return (
    <EmptyState
      icon={Repeat}
      color={theme.primary}
      title="Pas encore d’abonnement"
    >
      <Button
        icon={FileUp}
        label="Importer un relevé"
        onPress={() => {
          haptic.open()
          router.push('/import')
        }}
      />
      <Button
        kind="quiet"
        icon={ScanSearch}
        label="Relancer la recherche"
        onPress={onSearch}
      />
    </EmptyState>
  )
}

/** The page's blocks once series are found. */
function Found({
  groups,
  items,
  unfollowed,
  year,
  today,
  scroll,
  onOpen,
}: {
  groups: RecurringGroups<RecurringItemDto>
  items: RecurringItemDto[]
  unfollowed: UnfollowedExpenseDto[]
  /** Its page counts every account: none under a filter. */
  year: YearAhead<RecurringItemDto> | null
  today: string
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>
  onOpen: (item: RecurringItemDto, on?: 'decision') => void
}) {
  /** Where each debit section starts on the page. */
  const tops = useRef<Partial<Record<RecurringPart['key'], number>>>({})
  const out = useRef(0)
  const line = useHeadLine()
  const open = onOpen
  const parts = recurringParts(groups)
  const renewals = dueRenewals(items)
  const debits = [...groups.subscriptions, ...groups.fixed, ...groups.variable]
  const paying = payingAccounts(debits, useQuery(accountsQuery).data ?? [])
  const todo = renewals.length + groups.suggestions.length + unfollowed.length
  return (
    <>
      {parts.length > 0 && (
        <Summary
          parts={parts}
          onSection={(key) => {
            haptic.key()
            scroll.current?.scrollTo({
              y: out.current + (tops.current[key] ?? 0) - line - 18,
              animated: true,
            })
          }}
        />
      )}
      {todo > 0 && (
        <FoldCard section={SECTIONS.todo} count={todo} waiting>
          <Renewals items={renewals} today={today} onOpen={open} />
          <Suggestions items={groups.suggestions} onOpen={open} />
          <Unfollowed
            expenses={unfollowed}
            today={today}
            onOpen={(expense) => {
              haptic.open()
              router.push({
                pathname: '/pas-suivi',
                params: { id: expense.transactionId },
              })
            }}
          />
        </FoldCard>
      )}
      {debits.length > 0 && (
        <View
          style={{ gap: 28 }}
          onLayout={(event) => {
            out.current = event.nativeEvent.layout.y
          }}
        >
          {DEBITS.filter(({ key }) => groups[key].length > 0).map(
            ({ key, section }) => (
              <View
                key={key}
                onLayout={(event) => {
                  tops.current[key] = event.nativeEvent.layout.y
                }}
              >
                <Debits
                  section={section}
                  items={groups[key]}
                  today={today}
                  paying={paying}
                  onOpen={open}
                />
              </View>
            ),
          )}
        </View>
      )}
      {year !== null && year.totalCents > 0 && (
        <YearLines
          year={year}
          onOpen={(month) => {
            haptic.open()
            router.push({
              pathname: '/subscriptions/year',
              params: month ? { month } : {},
            })
          }}
        />
      )}
      <PutAway
        ended={groups.ended}
        dismissed={groups.dismissed}
        today={today}
        onOpen={open}
      />
    </>
  )
}

export default function SubscriptionsRoute() {
  return (
    <Gated path="/subscriptions">
      <Subscriptions />
    </Gated>
  )
}

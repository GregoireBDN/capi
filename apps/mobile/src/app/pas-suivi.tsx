import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import {
  sameCharges,
  unfollowedExplain,
  unfollowedFacts,
} from '@capi/shared/recurring-page'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { Mark } from '#/subscriptions/Mark'
import {
  attachCharges,
  detachCharges,
  followExpense,
  removeItem,
  unfollowedQuery,
  updateItem,
} from '#/subscriptions/queries'
import { SECTIONS } from '#/subscriptions/sections'
import { Button } from '#/ui/Button'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { T, TIGHT_TEXT } from '#/ui/T'
import { TextLink } from '#/ui/TextLink'
import { toast } from '#/ui/Toast'

/**
 * An unfollowed « Abonnements » charge, a half panel (#938) in the shape of
 * every yes or no of the page (#1268, one design with the web): its amount,
 * day, account and bank label, one sentence, then « Ignorer » and
 * « Suivre »; when it looks like a followed item, « C'est … » is the answer
 * and « Suivre comme nouveau » the quiet way under it.
 */
export default function UnfollowedRoute() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const list = useQuery(unfollowedQuery)
  // Kept once found: the answer takes it off the list before the panel closes.
  const [kept, setKept] = useState<UnfollowedExpenseDto>()
  const expense = list.data?.find((own) => own.transactionId === id) ?? kept
  if (expense && expense !== kept) setKept(expense)
  if (expense) return <Answer expense={expense} />
  return (
    <Sheet>
      {list.isError ? (
        <LoadError
          error={list.error}
          busy={list.isFetching}
          onRetry={() => void list.refetch()}
        />
      ) : (
        list.data && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Dépense introuvable" />
          </View>
        )
      )}
    </Sheet>
  )
}

type Sending = 'attach' | 'follow' | 'not' | null

function Answer({ expense }: { expense: UnfollowedExpenseDto }) {
  const theme = useTheme()
  const today = currentDay()
  const [sending, setSending] = useState<Sending>(null)
  const [error, setError] = useState<string | null>(null)
  const like = expense.looksLike
  const busy = sending !== null

  /** One answer, then the panel closes on what it did, with its undo. */
  async function send(
    kind: Exclude<Sending, null>,
    run: () => Promise<{ text: string; undo: () => Promise<unknown> }>,
  ) {
    if (busy) return
    setSending(kind)
    setError(null)
    try {
      const { text, undo } = await run()
      haptic.done()
      router.back()
      toast({
        text,
        action: {
          label: 'Annuler',
          run: () => {
            haptic.key()
            undo().catch((failure: unknown) =>
              toast({ text: saveFailure(failure) }),
            )
          },
        },
      })
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setSending(null)
    }
  }
  const follow = (keep: boolean) =>
    void send(keep ? 'follow' : 'not', async () => {
      const { item, previousStatus } = await followExpense(
        expense.transactionId,
        keep,
      )
      return {
        text: keep
          ? `${item.name} suivi chaque mois`
          : `${item.name} : pas un abonnement`,
        // Back to no item (it was made here), or to its status before.
        undo: () =>
          previousStatus === null
            ? removeItem(item.id)
            : updateItem(item.id, { status: previousStatus }),
      }
    })
  const attach = (id: string) =>
    void send('attach', async () => {
      const transactionIds = sameCharges(expense)
      const { item, absorbed } = await attachCharges(id, transactionIds)
      return {
        text: `Rangé dans ${item.name}`,
        undo: () =>
          detachCharges(item.id, { transactionIds, restore: absorbed }),
      }
    })

  return (
    <Sheet>
      <ScrollView
        contentContainerStyle={{ ...ROOM, paddingBottom: 60, gap: 18 }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
          <Mark
            item={{ name: expense.name, icon: null }}
            color={theme[SECTIONS.unfollowed.tone]}
            size={44}
          />
          <T
            size={22}
            weight={600}
            accessibilityRole="header"
            numberOfLines={2}
            style={{ flex: 1 }}
          >
            {expense.name}
          </T>
        </View>
        <View style={{ gap: 3 }}>
          <T
            size={36}
            weight={700}
            tabular
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {formatCents(expense.amountCents)}
          </T>
          {unfollowedFacts(expense, today)
            .filter((fact) => fact !== null)
            .map((fact) => (
              <T key={fact} size={17} color={theme.muted} selectable>
                {fact}
              </T>
            ))}
        </View>
        <T size={17}>{unfollowedExplain(expense)}</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Button
              kind="quiet"
              label="Ignorer"
              busy={sending === 'not'}
              disabled={busy}
              onPress={() => follow(false)}
            />
          </View>
          <View style={{ flex: 1 }}>
            {like ? (
              <Button
                label={`C’est ${like.name}`}
                busy={sending === 'attach'}
                disabled={busy}
                onPress={() => attach(like.id)}
              />
            ) : (
              <Button
                label="Suivre"
                busy={sending === 'follow'}
                disabled={busy}
                onPress={() => follow(true)}
              />
            )}
          </View>
        </View>
        {like && (
          <View style={{ alignItems: 'center' }}>
            <TextLink
              label="Suivre comme nouveau"
              disabled={busy}
              onPress={() => follow(true)}
            />
          </View>
        )}
        {error && (
          <T size={16} color={theme.destructive}>
            {error}
          </T>
        )}
      </ScrollView>
    </Sheet>
  )
}

import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import { sameCharges } from '@capi/shared/recurring-page'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { pale, useTheme } from '#/lib/theme'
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
import { toast } from '#/ui/Toast'

/**
 * An unfollowed « Abonnements » charge, a half panel (#938, the owner's
 * « La réponse d'abord »): its amount, day and account; the followed item
 * it probably is, with « C'est … » first; then « Suivre » and « Pas un
 * abonnement »; its series and its full bank label last.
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
          <T size={17} color={theme.muted}>
            {formatDayMonth(expense.bookingDate, today)} · {expense.accountName}
          </T>
        </View>
        {like && (
          <View
            style={{
              gap: 12,
              padding: 12,
              borderRadius: 22,
              backgroundColor: pale(
                like.categoryColor ?? theme[SECTIONS.subscription.tone],
                theme.card,
                theme,
              ),
            }}
          >
            <View
              accessible
              accessibilityLabel={`Ressemble à ${like.name}, ${formatCents(like.amountCents)}, le ${like.day} du mois`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
            >
              <Mark
                item={{ name: like.name, icon: null }}
                color={like.categoryColor ?? theme[SECTIONS.subscription.tone]}
              />
              <View style={{ flex: 1 }}>
                <T weight={600} numberOfLines={1}>
                  {like.name}
                </T>
                <T size={16} color={theme.muted} tabular>
                  {formatCents(like.amountCents)} · le{' '}
                  {like.day === 1 ? '1er' : like.day} du mois
                </T>
              </View>
            </View>
            <Button
              label={`C’est ${like.name}`}
              busy={sending === 'attach'}
              disabled={busy}
              onPress={() => attach(like.id)}
            />
          </View>
        )}
        <View style={{ gap: 8 }}>
          <Button
            kind={like ? 'quiet' : 'solid'}
            label={like ? 'Suivre comme nouveau' : 'Suivre chaque mois'}
            busy={sending === 'follow'}
            disabled={busy}
            onPress={() => follow(true)}
          />
          <Button
            kind="quiet"
            label="Pas un abonnement"
            busy={sending === 'not'}
            disabled={busy}
            onPress={() => follow(false)}
          />
        </View>
        {error && (
          <T size={16} color={theme.destructive}>
            {error}
          </T>
        )}
        {expense.occurrences.length > 1 && (
          <View
            accessibilityLabel="Même libellé"
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
          >
            {expense.occurrences.map((charge) => (
              <View
                key={charge.transactionId}
                style={{
                  borderRadius: 14,
                  paddingVertical: 5,
                  paddingHorizontal: 11,
                  backgroundColor: theme.control,
                }}
              >
                <T size={15} color={theme.muted} tabular>
                  {formatDayMonth(charge.date, today)} ·{' '}
                  {formatCents(charge.amountCents)}
                </T>
              </View>
            ))}
          </View>
        )}
        <View
          style={{ borderRadius: 18, padding: 13, backgroundColor: theme.card }}
        >
          <T size={15} color={theme.muted} selectable>
            {expense.rawLabel}
          </T>
        </View>
      </ScrollView>
    </Sheet>
  )
}

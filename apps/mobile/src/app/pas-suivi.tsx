import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { Ban, Check, Repeat, SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import { currentDay } from '@capi/shared/calendar'
import { formatCents } from '@capi/shared/money'
import { formatDayMonth } from '@capi/shared/recurring'
import { sameCharges, seenDays } from '@capi/shared/recurring-page'
import type { UnfollowedExpenseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { ROOM } from '#/operations/DetailPage'
import { bandFill } from '#/subscriptions/BandCard'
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
import { toast, toastFailed } from '#/ui/Toast'

const WHITE = '#ffffff'

/**
 * An unfollowed « Abonnements » charge, a half panel (#938; the owner's
 * « Carte de couleur », #1268, one design with the web): a card filled with
 * the section's colour with its name, account, amount and the days it was
 * charged; then « Suivre chaque mois » and, under it, « Pas un
 * abonnement ». When it looks like a followed item, « C'est … » is the main
 * key and « Suivre comme nouveau » goes under it.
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
  const tone = theme[SECTIONS.unfollowed.tone]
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
              toastFailed(saveFailure(failure)),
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
          ? `Suivi chaque mois · ${item.name}`
          : `Pas un abonnement · ${item.name}`,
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
        <View
          style={{
            borderRadius: 30,
            padding: 18,
            gap: 14,
            backgroundColor: bandFill(tone),
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
            <Mark
              item={{ name: expense.name, icon: null }}
              color={tone}
              size={44}
              onFill
            />
            <View style={{ flex: 1 }}>
              <T
                size={20}
                weight={600}
                color={WHITE}
                accessibilityRole="header"
                numberOfLines={1}
              >
                {expense.name}
              </T>
              <T size={15.5} color={WHITE} numberOfLines={1}>
                {expense.accountName}
              </T>
            </View>
          </View>
          <T
            size={40}
            weight="figure"
            color={WHITE}
            numberOfLines={1}
            adjustsFontSizeToFit
            maxFontSizeMultiplier={TIGHT_TEXT}
          >
            {formatCents(expense.amountCents)}
          </T>
          <View
            accessibilityLabel={`Prélevé ${seenDays(expense)
              .map((day) => formatDayMonth(day, today))
              .join(', ')}`}
            style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}
          >
            {seenDays(expense).map((day) => (
              <View
                key={day}
                style={{
                  borderRadius: 14,
                  paddingVertical: 5,
                  paddingHorizontal: 11,
                  backgroundColor: 'rgba(255,255,255,0.2)',
                }}
              >
                <T size={15} weight={500} color={WHITE} tabular>
                  {formatDayMonth(day, today)}
                </T>
              </View>
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          {like ? (
            <Button
              icon={Check}
              label={`C’est ${like.name}`}
              busy={sending === 'attach'}
              disabled={busy}
              onPress={() => attach(like.id)}
            />
          ) : (
            <Button
              icon={Repeat}
              label="Suivre chaque mois"
              busy={sending === 'follow'}
              disabled={busy}
              onPress={() => follow(true)}
            />
          )}
          {like && (
            <Button
              kind="quiet"
              icon={Repeat}
              label="Suivre comme nouveau"
              busy={sending === 'follow'}
              disabled={busy}
              onPress={() => follow(true)}
            />
          )}
          <Button
            kind="quiet"
            icon={Ban}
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
      </ScrollView>
    </Sheet>
  )
}

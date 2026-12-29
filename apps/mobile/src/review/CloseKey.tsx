import { useMutation } from '@tanstack/react-query'
import { Lock, LockOpen } from 'lucide-react-native'
import { Alert, Platform } from 'react-native'
import {
  closeAnywayWords,
  closeKey,
  monthCloseFailure,
} from '@capi/shared/month-review'
import type { MonthCloseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ApiError } from '#/lib/session-fetch'
import { Button } from '#/ui/Button'
import { toast, toastFailed } from '#/ui/Toast'
import { dropNote, monthWrites, noteToClose } from './month-note'
import { closeMonth, reopenMonth } from './queries'

const refused = (error: unknown) => {
  haptic.refused()
  toastFailed(
    monthCloseFailure(error instanceof ApiError ? error.status : null),
  )
}

/**
 * « Clôturer » (one tap when nothing is left to fix, the iPhone's question
 * otherwise) or « Rouvrir »: closing freezes the month's report with its
 * note, reopening lets it follow the figures again.
 */
export function CloseKey({
  review,
  left,
}: {
  review: MonthCloseDto
  /** The steps still to fix. */
  left: number
}) {
  const { month } = review
  const close = useMutation({
    ...monthWrites(month),
    mutationFn: () => closeMonth(month, noteToClose(review)),
    onSuccess: () => {
      dropNote(month)
      haptic.done()
      toast({ text: 'Mois clôturé' })
    },
    onError: refused,
  })
  const reopen = useMutation({
    mutationFn: () => reopenMonth(month),
    onSuccess: () => {
      haptic.done()
      toast({ text: 'Mois rouvert' })
    },
    onError: refused,
  })
  if (review.status === 'closed')
    return (
      <Button
        kind="quiet"
        icon={LockOpen}
        label="Rouvrir"
        busy={reopen.isPending}
        onPress={() => reopen.mutate()}
      />
    )
  const key = closeKey(review, left)
  const ask = () => {
    // A browser has no such question: that build is for screenshots only.
    if (!key.asks || Platform.OS === 'web') return close.mutate()
    haptic.key()
    const words = closeAnywayWords(left)
    Alert.alert(words.title, words.description, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Clôturer', onPress: () => close.mutate() },
    ])
  }
  return (
    <Button
      kind={key.ready ? 'solid' : 'quiet'}
      icon={Lock}
      label={key.label}
      disabled={!review.closable}
      busy={close.isPending}
      onPress={ask}
    />
  )
}

import { Check, RotateCw } from 'lucide-react-native'
import { View } from 'react-native'
import { NOTE_MAX_LENGTH } from '@capi/shared/month-review'
import type { MonthCloseDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { SectionTitle } from '#/ui/SectionTitle'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { useMonthNote } from './month-note'
import type { NoteStatus } from './month-note'

/**
 * « Note » (#1283): the month's note written on the page, above the close,
 * saved by itself. A closed month shows the note it was closed with, or
 * nothing.
 */
export function Note({ review }: { review: MonthCloseDto }) {
  // One field per month: the draft of one never shows in another.
  if (review.status === 'open')
    return <NoteField key={review.month} review={review} />
  if (!review.notes) return null
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle>Note</SectionTitle>
      <Card style={{ padding: 18 }}>
        <T>{review.notes}</T>
      </Card>
    </View>
  )
}

function NoteField({ review }: { review: MonthCloseDto }) {
  const theme = useTheme()
  const note = useMonthNote(review)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle
        end={<SaveState status={note.status} onRetry={note.retry} />}
      >
        Note
      </SectionTitle>
      <TextInput
        accessibilityLabel="Note du mois"
        placeholder="Ce qui a marqué le mois…"
        placeholderTextColor={theme.muted}
        multiline
        scrollEnabled={false}
        value={note.text}
        maxLength={NOTE_MAX_LENGTH}
        maxFontSizeMultiplier={LARGEST_TEXT}
        onChangeText={note.type}
        onBlur={note.leave}
        style={{
          minHeight: 112,
          padding: 18,
          borderRadius: radii.card,
          fontSize: 19,
          lineHeight: 26,
          fontFamily: face(400),
          textAlignVertical: 'top',
          color: theme.foreground,
          backgroundColor: theme.card,
          boxShadow: theme.shadow,
        }}
      />
    </View>
  )
}

/** Saved, or not: level with the title, a tap tries again. */
function SaveState({
  status,
  onRetry,
}: {
  status: NoteStatus
  onRetry: () => void
}) {
  const theme = useTheme()
  if (status === 'failed')
    return (
      <Press
        accessibilityLabel="Note pas enregistrée, réessayer"
        onPress={() => {
          haptic.key()
          onRetry()
        }}
        style={{
          minHeight: 44,
          gap: 6,
          paddingHorizontal: 12,
          borderRadius: 22,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.fill,
        }}
      >
        <RotateCw size={16} color={theme.destructive} />
        <T size={15} weight={600} color={theme.destructive}>
          Réessayer
        </T>
      </Press>
    )
  if (status === 'idle') return null
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{ gap: 4, flexDirection: 'row', alignItems: 'center' }}
    >
      {status === 'saved' && <Check size={15} color={theme.muted} />}
      <T size={15} color={theme.muted}>
        {status === 'saving' ? 'Enregistrement…' : 'Enregistrée'}
      </T>
    </View>
  )
}

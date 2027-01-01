import { doubtWords, foreignAmount, SOURCE_LABELS } from '@capi/shared/captures'
import type { DeclinedDoubt } from '@capi/shared/captures'
import { DECLINED_ANSWERS } from '@capi/shared/statement-preview'
import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { AnswerKeys, PILE_LINE, PileCard, PileWords } from '#/ui/Pile'
import { SectionTitle } from '#/ui/SectionTitle'
import { T } from '#/ui/T'
import { SOURCE_ICONS } from './source-icons'

/** How many a section holds, at the end of its title. */
export function SectionCount({ value }: { value: number }) {
  const theme = useTheme()
  return (
    <T weight={600} color={theme.muted} tabular>
      {value}
    </T>
  )
}

/**
 * « Peut-être refusés » (#1865), the web's own, over the payments to file:
 * one question at a time, as a statement's « À décider ». « Garder » says it
 * was paid, for good; « Supprimer » deletes it. Nothing goes without an
 * answer.
 */
export function DeclinedPile({
  lines,
  year,
  busy,
  onKeep,
  onDelete,
}: {
  lines: readonly (CaptureInboxLineDto & { doubt: DeclinedDoubt })[]
  /** The current year: its days are written without it. */
  year: string
  busy: boolean
  onKeep: (line: CaptureInboxLineDto) => void
  onDelete: (line: CaptureInboxLineDto) => void
}) {
  const theme = useTheme()
  const line = lines.at(0)
  if (!line) return null
  const words = doubtWords(line, year)
  return (
    <View style={{ gap: 11 }}>
      <SectionTitle end={<SectionCount value={lines.length} />}>
        Peut-être refusés
      </SectionTitle>
      <PileCard count={lines.length}>
        <Animated.View key={line.id} entering={FadeInDown.duration(200)}>
          <View
            accessible
            accessibilityLabel={`${line.merchant}, ${SOURCE_LABELS[line.source]}, ${words}`}
            style={PILE_LINE}
          >
            <Disc
              icon={SOURCE_ICONS[line.source]}
              color={theme.primary}
              size={40}
            />
            <PileWords
              name={line.merchant}
              words={words}
              cents={line.amountCents}
              figure={foreignAmount(line)}
            />
          </View>
        </Animated.View>
        <AnswerKeys
          name={line.merchant}
          answers={DECLINED_ANSWERS}
          disabled={busy}
          onAnswer={(answer) =>
            answer === 'keep' ? onKeep(line) : onDelete(line)
          }
        />
      </PileCard>
    </View>
  )
}

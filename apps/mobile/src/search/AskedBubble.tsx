import { View } from 'react-native'
import Animated, { FadeInDown } from 'react-native-reanimated'
import { saidBy } from '@capi/shared/conversation'
import type { Changeable } from '@capi/shared/conversation'
import { leftOutWords, piecesOf } from '@capi/shared/conversation-words'
import type { Piece } from '@capi/shared/conversation-words'
import { useCovering } from '#/lib/covering'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { POINT, ROUND } from './bubble'
import type { CapiTurn } from './use-conversation'

const SIZE = 18
/** The room between two words, and over a word's key. */
const SPACE = 5

/** The word of the last question that is being changed, if any. */
export interface PickedWord {
  picked: Changeable | null
  onPick: (part: Changeable) => void
  /** Opens the page where the word Capi does not know is explained. */
  onLearn: () => void
  /** Forgets the word that was just explained. */
  onUndo: () => void
}

const isKey = ({ part, learnable }: Piece) =>
  learnable || part === 'account' || part === 'period'

/** Plain words one by one, so that they wrap around what was read. */
const wordsOf = (piece: Piece): Piece[] =>
  piece.part
    ? [piece]
    : piece.text
        // The « ? » after a key comes with the space that holds it.
        .replace(/^\u00a0/, '')
        .split(/ +/)
        .filter(Boolean)
        .map((text) => ({ text }))

/**
 * The user's bubble: on the right, blue. Under its answer, the words Capi
 * read stand out and a tap changes them; the ones it left out are struck
 * through (#1711, the owner's choice).
 */
export function AskedBubble({
  turn,
  word,
}: {
  turn: CapiTurn
  /** Null but for the last question: its keys are the ones over the field. */
  word: PickedWord | null
}) {
  const theme = useTheme()
  const pieces = piecesOf(turn)
  // A tester's picture covers a question whole, never word by word.
  const whole = useCovering() !== null || pieces.length === 1
  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      style={{
        alignSelf: 'flex-end',
        maxWidth: '82%',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: ROUND,
        borderBottomRightRadius: POINT,
        backgroundColor: theme.primary,
      }}
    >
      {whole ? (
        <T size={SIZE} color={theme.onPrimary}>
          {saidBy(turn)}
        </T>
      ) : (
        <Words turn={turn} pieces={pieces.flatMap(wordsOf)} word={word} />
      )}
    </Animated.View>
  )
}

function Words({
  turn,
  pieces,
  word,
}: {
  turn: CapiTurn
  pieces: readonly Piece[]
  word: PickedWord | null
}) {
  const theme = useTheme()
  const leftOut = leftOutWords(turn.reply?.read.unused ?? [])
  const spoken = [saidBy(turn), leftOut].filter(Boolean).join('. ')
  const isTapped = (piece: Piece) => word !== null && isKey(piece)
  // Read whole on its first plain word, not one word after the other.
  const first = pieces.findIndex((piece) => !isTapped(piece))
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: SPACE,
      }}
    >
      {pieces.map(({ text, part, learnable }, at) =>
        word && learnable ? (
          <UnknownKey key={at} text={text} onLearn={word.onLearn} />
        ) : word && (part === 'account' || part === 'period') ? (
          <WordKey key={at} text={text} part={part} word={word} />
        ) : (
          <T
            key={at}
            size={SIZE}
            color={theme.onPrimary}
            accessible={at === first}
            accessibilityLabel={at === first ? spoken : undefined}
            accessibilityElementsHidden={at !== first}
            importantForAccessibility={at === first ? 'yes' : 'no'}
            style={part === 'unused' ? STRUCK : undefined}
          >
            {text}
          </T>
        ),
      )}
    </View>
  )
}

const STRUCK = { opacity: 0.75, textDecorationLine: 'line-through' } as const

/** A word Capi does not know: tapped, the user says what it is (#1712). */
function UnknownKey({ text, onLearn }: { text: string; onLearn: () => void }) {
  const theme = useTheme()
  return (
    <Press
      accessibilityLabel={`${text}, dire ce que c’est`}
      hitSlop={10}
      onPress={() => {
        haptic.open()
        onLearn()
      }}
      style={{
        maxWidth: '100%',
        marginVertical: 1,
        paddingHorizontal: 7,
        borderRadius: 8,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: theme.onPrimary,
      }}
    >
      <T
        size={SIZE}
        weight={600}
        color={theme.onPrimary}
        style={{ textDecorationLine: 'line-through' }}
      >
        {text}
      </T>
    </Press>
  )
}

/** A word Capi read: tapped, what can take its place is over the field. */
function WordKey({
  text,
  part,
  word: { picked, onPick },
}: {
  text: string
  part: Changeable
  word: PickedWord
}) {
  const theme = useTheme()
  const isPicked = picked === part
  return (
    <Press
      accessibilityLabel={`${text}, changer`}
      accessibilityState={{ selected: isPicked }}
      hitSlop={10}
      onPress={() => {
        haptic.choice()
        onPick(part)
      }}
      style={{
        maxWidth: '100%',
        marginVertical: 1,
        paddingHorizontal: 7,
        paddingVertical: 1,
        borderRadius: 8,
        backgroundColor: isPicked ? theme.onPrimary : `${theme.onPrimary}33`,
      }}
    >
      <T
        size={SIZE}
        weight={600}
        color={isPicked ? theme.primary : theme.onPrimary}
      >
        {text}
      </T>
    </Press>
  )
}

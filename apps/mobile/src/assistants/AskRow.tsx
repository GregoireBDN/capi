import { askLabel, askModule } from '@capi/shared/ask-phrases'
import type { AskPhraseId } from '@capi/shared/ask-phrases'
import { router } from 'expo-router'
import { ArrowUp, Sparkles } from 'lucide-react-native'
import { View } from 'react-native'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SettingsLink } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { useAccesses } from './use-accesses'

/**
 * Whether the page's question can be asked: modules on, one connected; null
 * while that is read.
 */
export function useAskable(phrase: AskPhraseId): boolean | null {
  const isOn = useModules()
  const { reading, states } = useAccesses()
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return false
  if (reading) return null
  return states.some((state) => state.connected)
}

const askHref = (phrase: AskPhraseId, month?: string) =>
  `/question?phrase=${phrase}${month ? `&month=${month}` : ''}` as const

/**
 * « Demander à l’IA » on a page (#1059): one card that opens the question's
 * half panel. Nothing while « Assistant IA » or the question's module is
 * off, or while no assistant is connected. The question carries at most the
 * page's month.
 */
export function AskRow({
  phrase,
  month,
  title = 'Demander à l’IA',
}: {
  phrase: AskPhraseId
  month?: string
  title?: string
}) {
  const theme = useTheme()
  const askable = useAskable(phrase)
  if (!askable) return null
  return (
    <SettingsLink
      icon={Sparkles}
      color={theme.chart7}
      title={title}
      to={askHref(phrase, month)}
    />
  )
}

/**
 * The page's question, ready to ask (Bilan, #1900, the owner's « Une question
 * toute prête », 2027-01-01, over a round ✳ he did not see; the web's
 * `AskQuestion`): one white card that reads as the question itself, and a
 * blue « ↑ ». Under the same conditions as `AskRow`.
 */
export function AskQuestion({
  phrase,
  month,
}: {
  phrase: AskPhraseId
  month?: string
}) {
  const theme = useTheme()
  const askable = useAskable(phrase)
  if (askable === false) return null
  return (
    <Press
      sink={0.98}
      accessibilityLabel={`Demander à l’IA : ${askLabel(phrase)}`}
      disabled={!askable}
      onPress={() => {
        haptic.open()
        router.push(askHref(phrase, month))
      }}
      // Its place is kept while the assistants are read.
      style={{ opacity: askable ? 1 : 0 }}
    >
      <Card
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          padding: 14,
          paddingLeft: 18,
        }}
      >
        <View style={{ flex: 1, gap: 1 }}>
          <T size={15.5} color={theme.muted}>
            Demander à l’IA
          </T>
          <T size={18.5} weight={600}>
            {askLabel(phrase)}
          </T>
        </View>
        <View
          style={{
            width: ASK,
            height: ASK,
            borderRadius: ASK / 2,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: theme.primary,
          }}
        >
          <ArrowUp size={24} color={theme.onPrimary} strokeWidth={2.6} />
        </View>
      </Card>
    </Press>
  )
}

const ASK = 46
const KEY = 32

/**
 * The same question as a small ✳ at the end of a section's title (the
 * web's, #1546): Patrimoine's « Investissements ». Nothing under the same
 * conditions as `AskRow`.
 */
export function AskKey({
  phrase,
  label = 'Demander à l’IA',
}: {
  phrase: AskPhraseId
  /** What it does, for VoiceOver. */
  label?: string
}) {
  const theme = useTheme()
  const askable = useAskable(phrase)
  if (!askable) return null
  return (
    <Press
      sink={0.9}
      hitSlop={6}
      accessibilityLabel={label}
      onPress={() => {
        haptic.open()
        router.push(askHref(phrase))
      }}
      style={{
        width: KEY,
        height: KEY,
        borderRadius: KEY / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.fill,
      }}
    >
      <Sparkles size={17} color={theme.foreground} />
    </Press>
  )
}

import { askModule } from '@capi/shared/ask-phrases'
import type { AskPhraseId } from '@capi/shared/ask-phrases'
import { router } from 'expo-router'
import { Sparkles } from 'lucide-react-native'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SettingsLink } from '#/settings/SettingsRows'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { useAccesses } from './use-accesses'

/** Whether the page's question can be asked: modules on, one connected. */
function useAskable(phrase: AskPhraseId): boolean {
  const isOn = useModules()
  const { states } = useAccesses()
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return false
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
 * The page's question as a pale violet ✳ at the end of its title (Bilan,
 * #1900; the web's `AskDisc`), under the same conditions as `AskRow`.
 */
export function AskDisc({
  phrase,
  month,
}: {
  phrase: AskPhraseId
  month?: string
}) {
  const theme = useTheme()
  const askable = useAskable(phrase)
  if (!askable) return null
  return (
    <Press
      sink={0.9}
      hitSlop={4}
      accessibilityLabel="Demander à l’IA"
      onPress={() => {
        haptic.open()
        router.push(askHref(phrase, month))
      }}
    >
      <Disc icon={Sparkles} color={theme.chart7} size={40} />
    </Press>
  )
}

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

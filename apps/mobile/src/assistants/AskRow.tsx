import { askModule } from '@capi/shared/ask-phrases'
import type { AskPhraseId } from '@capi/shared/ask-phrases'
import { Sparkles } from 'lucide-react-native'
import { useModules } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { SettingsLink } from '#/settings/SettingsRows'
import { useAccesses } from './use-accesses'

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
  const isOn = useModules()
  const { states } = useAccesses()
  const module = askModule(phrase)
  if (!isOn('assistant') || (module && !isOn(module))) return null
  if (!states.some((state) => state.connected)) return null
  return (
    <SettingsLink
      icon={Sparkles}
      color={theme.chart7}
      title={title}
      to={`/question?phrase=${phrase}${month ? `&month=${month}` : ''}`}
    />
  )
}

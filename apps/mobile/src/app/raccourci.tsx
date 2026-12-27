import {
  CAPTURE_WORDS,
  captureGuide,
  SHORTCUTS_APP,
} from '@capi/shared/capture-setup'
import { useLocalSearchParams } from 'expo-router'
import { ExternalLink } from 'lucide-react-native'
import { Linking } from 'react-native'
import { PanelPage } from '#/budget/PanelPage'
import { Frieze } from '#/capture/Frieze'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** Under the panel's name: what the steps are for, in a few words. */
function About({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16.5} color={theme.muted}>
      {children}
    </T>
  )
}

/**
 * « Apple Pay », « Siri et bouton Action » or « Capture d’écran ou ticket »
 * (`?pour=apple_pay|siri|image`, #1018, #1020), a half panel: the steps to
 * follow in the iPhone's Raccourcis, all on one page, and the key that
 * opens it. The words are the web app's (`CAPTURE_GUIDES`).
 */
export default function ShortcutPanel() {
  const { pour } = useLocalSearchParams<{ pour?: string }>()
  const guide = captureGuide(pour)
  if (!guide) return <Sheet>{null}</Sheet>
  return (
    <Sheet>
      <PanelPage title={guide.title} foot={110}>
        <About>{guide.description}</About>
        <Frieze steps={guide.steps} />
      </PanelPage>
      <KeyboardDock>
        <Button
          icon={ExternalLink}
          label={CAPTURE_WORDS.openShortcuts}
          onPress={() => {
            haptic.open()
            void Linking.openURL(SHORTCUTS_APP).catch(() => undefined)
          }}
        />
      </KeyboardDock>
    </Sheet>
  )
}

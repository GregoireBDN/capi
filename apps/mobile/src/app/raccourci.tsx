import {
  CAPTURE_WORDS,
  captureGuide,
  SHORTCUTS_APP,
} from '@capi/shared/capture-setup'
import { useLocalSearchParams } from 'expo-router'
import { ArrowLeft, ArrowRight } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import { GuideSteps } from '#/capture/GuideSteps'
import { useInstall } from '#/capture/InstallStep'
import { haptic } from '#/lib/haptics'
import { Button } from '#/ui/Button'
import { KeyboardDock } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { Sheet } from '#/ui/Sheet'

/** The step a link asks for (`?etape=2`), kept inside the guide. */
const firstStep = (asked: string | undefined, count: number) => {
  const at = Number(asked) - 1
  return Number.isInteger(at) && at > 0 && at < count ? at : 0
}

/**
 * « Quand je paie », « En le disant » or « Avec une photo »
 * (`?pour=apple_pay|siri|image`, #1018, #1020, redone in #1781), a half
 * panel: the steps to follow on the iPhone, one a screen, « Retour » and
 * « Suivant » side by side at its foot, « Ouvrir Raccourcis » on the last.
 * The shortcut is installed in the first step itself (#1821): never a
 * second panel, and « Retour » always goes one back. The words are the web app's
 * (`CAPTURE_GUIDES`).
 */
export default function ShortcutPanel() {
  const { pour, etape } = useLocalSearchParams<{
    pour?: string
    etape?: string
  }>()
  const guide = captureGuide(pour)
  const [at, setAt] = useState(() => firstStep(etape, guide?.steps.length ?? 0))
  const install = useInstall()
  if (!guide) return <Sheet>{null}</Sheet>
  const last = at === guide.steps.length - 1
  const installs = guide.steps[at].installs !== undefined
  const installing = installs && install.phase !== 'start'
  // How long and who: a choice moves on, not « Suivant ».
  const asking =
    installing && install.phase !== 'ready' && install.phase !== 'link'
  const go = (to: number) => {
    haptic.key()
    setAt(to)
  }
  return (
    <Sheet>
      <PanelPage title={guide.title} foot={110}>
        <GuideSteps guide={guide} at={at} onAt={setAt} install={install} />
      </PanelPage>
      <KeyboardDock>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(at > 0 || installing) && (
            <View style={{ flex: 1 }}>
              <Button
                kind="quiet"
                icon={ArrowLeft}
                label={CAPTURE_WORDS.back}
                onPress={() => (installing ? install.back() : go(at - 1))}
              />
            </View>
          )}
          {!asking && (
            <View style={{ flex: 1.8 }}>
              {last ? (
                <Button
                  label={CAPTURE_WORDS.openShortcuts}
                  onPress={() => {
                    haptic.open()
                    void Linking.openURL(SHORTCUTS_APP).catch(() => undefined)
                  }}
                />
              ) : (
                <Button
                  kind={installs ? 'quiet' : 'solid'}
                  icon={ArrowRight}
                  label={
                    installs && !installing
                      ? CAPTURE_WORDS.installed
                      : CAPTURE_WORDS.next
                  }
                  onPress={() =>
                    installing && install.phase === 'ready'
                      ? install.next()
                      : go(at + 1)
                  }
                />
              )}
            </View>
          )}
        </View>
      </KeyboardDock>
    </Sheet>
  )
}

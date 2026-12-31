import {
  CAPTURE_WORDS,
  captureGuide,
  openShortcut,
} from '@capi/shared/capture-setup'
import type { SetupGuide } from '@capi/shared/capture-setup'
import { router, useLocalSearchParams } from 'expo-router'
import { ArrowLeft } from 'lucide-react-native'
import { View } from 'react-native'
import { InstallStep, openLink, useInstall } from '#/capture/InstallStep'
import { ReadyStep } from '#/capture/ReadyStep'
import { Button } from '#/ui/Button'
import { KeyboardDock, useDockRoom } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { Sheet } from '#/ui/Sheet'

/**
 * « Quand je paie », « En le disant » or « Avec une photo »
 * (`?pour=apple_pay|siri|image`, #1018, #1020, redone in #1821), a half
 * panel: the shortcut to install, to link, then ready, one white card and
 * one blue key at a time. No numbered rounds nor « Suivant » (the owner,
 * 2026-12-31): each key goes on by itself, « Retour » one back. The words
 * are the web app's (`CAPTURE_GUIDES`).
 */
export default function ShortcutPanel() {
  const { pour } = useLocalSearchParams<{ pour?: string }>()
  const guide = captureGuide(pour)
  const install = useInstall()
  const room = useDockRoom()
  if (!guide) return <Sheet>{null}</Sheet>
  const { phase } = install
  return (
    <Sheet>
      <PanelPage title={guide.title} foot={room} fill>
        {phase === 'ready' ? (
          <ReadyStep ready={guide.ready} />
        ) : (
          <InstallStep install={install} phase={phase} file={guide.shortcut} />
        )}
      </PanelPage>
      <KeyboardDock>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {phase !== 'install' && (
            <View style={{ flex: 1 }}>
              <Button
                kind="quiet"
                icon={ArrowLeft}
                label={CAPTURE_WORDS.back}
                onPress={install.back}
              />
            </View>
          )}
          {(phase === 'install' || phase === 'link') && (
            <View style={{ flex: 1.8 }}>
              <Button
                kind="quiet"
                label={
                  phase === 'install'
                    ? CAPTURE_WORDS.installed
                    : CAPTURE_WORDS.linked
                }
                onPress={install.pass}
              />
            </View>
          )}
          {phase === 'ready' && (
            <View style={{ flex: 1.8 }}>
              <ReadyKey guide={guide} />
            </View>
          )}
        </View>
      </KeyboardDock>
    </Sheet>
  )
}

/** The blue key once ready: the shortcut's switch, else it is over. */
function ReadyKey({ guide }: { guide: SetupGuide }) {
  if (!guide.ready.switchOn)
    return <Button label={CAPTURE_WORDS.done} onPress={() => router.back()} />
  return (
    <Button
      label={CAPTURE_WORDS.openShortcut}
      onPress={() => openLink(openShortcut(guide.shortcut))}
    />
  )
}

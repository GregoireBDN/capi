import { LISTEN } from '@capi/shared/answer-reader'
import { setReadsAloud, useReadsAloud } from '#/lib/read-aloud'
import { useCanSpeak } from '#/lib/voice'
import { SettingsGroup, SettingsSwitchRow } from './SettingsList'

/**
 * Compte › « Lire les réponses à voix haute » (#1677), off by default: the
 * assistant's answers, amounts included. This browser's own choice, and
 * nothing where no French voice speaks on the device.
 */
export function ReadAloudSetting() {
  const always = useReadsAloud()
  if (!useCanSpeak()) return null
  return (
    <SettingsGroup title={LISTEN.title}>
      <SettingsSwitchRow
        tile={{ glyph: 'speaker-high', tone: 'blue' }}
        title={LISTEN.always}
        checked={always}
        onCheckedChange={setReadsAloud}
      />
    </SettingsGroup>
  )
}

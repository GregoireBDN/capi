import { useState } from 'react'
import { LISTEN } from '@capi/shared/answer-reader'
import { keepReadsAloud, readsAloud } from '#/lib/device'
import { useTheme } from '#/lib/theme'
import { useCanSpeak } from '#/lib/voice'
import { SettingsSection } from '#/settings/SettingsRows'
import { Card } from '#/ui/Card'
import { TileSwitchRow } from '#/ui/TileSwitchRow'

/**
 * Compte › « Lire les réponses à voix haute » (#1677), off by default: the
 * assistant's answers, amounts included. This phone's own choice.
 */
export function ReadAloudSection() {
  const theme = useTheme()
  const [always, setAlways] = useState(readsAloud)
  if (!useCanSpeak()) return null
  return (
    <SettingsSection title={LISTEN.title}>
      <Card style={{ paddingVertical: 4 }}>
        <TileSwitchRow
          glyph="speaker-high"
          color={theme.primary}
          title={LISTEN.always}
          value={always}
          onChange={(on) => {
            setAlways(on)
            keepReadsAloud(on)
          }}
        />
      </Card>
    </SettingsSection>
  )
}

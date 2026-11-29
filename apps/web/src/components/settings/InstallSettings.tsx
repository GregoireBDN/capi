import { AppWindowIcon, DownloadIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  readInstallChoices,
  setAlwaysOpen,
  setNeverAsk,
} from '#/lib/pwa/install-choices'
import { SettingsGroup, SettingsSwitchRow } from './SettingsList'

/**
 * The install prompt's two lasting choices (#539), undone here: saved in this
 * browser only, like the prompt saves them.
 */
export function InstallSettings() {
  // Read after hydration: the server has no storage.
  const [choices, setChoices] = useState({
    never: false,
    alwaysOpen: false,
    saidInstalled: false,
    dismissed: false,
  })
  useEffect(() => setChoices(readInstallChoices()), [])

  return (
    <SettingsGroup label="Application">
      <SettingsSwitchRow
        icon={DownloadIcon}
        tone="info"
        title="Proposer d’installer l’app"
        checked={!choices.never}
        onCheckedChange={(checked) => {
          setNeverAsk(!checked)
          setChoices(readInstallChoices())
        }}
      />
      <SettingsSwitchRow
        icon={AppWindowIcon}
        tone="info"
        title="Toujours ouvrir dans l’app"
        checked={choices.alwaysOpen}
        onCheckedChange={(checked) => {
          setAlwaysOpen(checked)
          setChoices(readInstallChoices())
        }}
      />
    </SettingsGroup>
  )
}

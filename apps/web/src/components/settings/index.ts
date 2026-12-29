// Public surface of components/settings: what the rest of the app uses.
// Import it through this file only; its other files are internal (#971).
export { InstallSettings } from './InstallSettings'
export { PushSettings } from './PushSettings'
export {
  SettingsButtonRow,
  SettingsGroup,
  SettingsIcon,
  SettingsSection,
  SettingsSwitchDetailRow,
  type SettingsTone,
} from './SettingsList'
export { settingsIcon } from './settings-icons'
export { ThemeChoice } from './ThemeChoice'
export { ThemeTiles } from './ThemeTiles'

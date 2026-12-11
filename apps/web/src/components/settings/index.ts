// Public surface of the settings components: what other folders and routes use. Import
// settings through this file only; its other files are internal (#971).
export { InstallSettings } from './InstallSettings'
export { PushSettings } from './PushSettings'
export {
  SETTINGS_TONES,
  SettingsGroup,
  SettingsIcon,
  SettingsSection,
  SettingsSwitchDetailRow,
  type SettingsTone,
} from './SettingsList'
export { ThemeChoice } from './ThemeChoice'
export { ThemeTiles } from './ThemeTiles'

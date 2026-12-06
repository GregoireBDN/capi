import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { InstallSettings } from '#/components/settings/InstallSettings'
import { SettingsSection } from '#/components/settings/SettingsList'

export const Route = createFileRoute('/_app/_settings/settings/install')({
  head: () => ({ meta: [{ title: 'Installer l’app · Capi' }] }),
  component: InstallRoute,
})

/**
 * Réglages › Installer l’app: the install prompt's two lasting choices
 * (#539), saved in this browser. Réglages links here only from a browser
 * tab: opened from the installed app they mean nothing.
 */
function InstallRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Installer l’app" />
      <SettingsSection>
        <InstallSettings />
      </SettingsSection>
    </div>
  )
}

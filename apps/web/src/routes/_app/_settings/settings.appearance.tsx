import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useId, useState } from 'react'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { InstallSettings } from '#/components/settings/InstallSettings'
import { SettingsSection } from '#/components/settings/SettingsList'
import { ThemeTiles } from '#/components/settings/ThemeTiles'
import { isStandalone } from '#/lib/pwa/browser'

export const Route = createFileRoute('/_app/_settings/settings/appearance')({
  head: () => ({ meta: [{ title: 'Apparence · Capi' }] }),
  component: AppearanceRoute,
})

/**
 * Réglages › Apparence: the theme, three pictures to tap (a computer also
 * has it in the header's account menu, `AccountMenu`), then the install
 * prompt's two choices, in a browser only.
 */
function AppearanceRoute() {
  const titleId = useId()
  // Read after hydration: the server cannot tell.
  const [standalone, setStandalone] = useState(true)
  useEffect(() => setStandalone(isStandalone()), [])
  return (
    <div className="@container space-y-6">
      <PageHeader title="Apparence" />
      <section
        aria-labelledby={titleId}
        className="glass-card rounded-card space-y-3 p-3"
      >
        <h2 id={titleId} className="text-muted-foreground text-sm font-medium">
          Thème
        </h2>
        <ThemeTiles labelledBy={titleId} />
      </section>
      {/* Saved in this browser (#539); pointless once opened from the
          installed app, so left out there. */}
      {!standalone && (
        <SettingsSection title="Installer l’app">
          <InstallSettings />
        </SettingsSection>
      )}
    </div>
  )
}

import { SETTING_ICONS } from '#/settings/setting-pages'
import { useState } from 'react'
import type { ThemeChoice } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { chooseTheme, useMe } from '#/lib/queries'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { ThemeTiles } from '#/nav/ThemeTiles'
import { SettingsSection } from '#/settings/SettingsRows'
import { toast } from '#/ui/Toast'

/** Réglages › Apparence: the theme, three pictures to tap. */
export default function AppearancePage() {
  const saved = useMe().data?.theme ?? 'auto'
  const [chosen, setChosen] = useState<ThemeChoice>(saved)
  const choose = (theme: ThemeChoice) => {
    setChosen(theme)
    chooseTheme(theme).catch(() => {
      haptic.refused()
      toast({ text: 'Thème gardé, sur ce téléphone seulement', tone: 'info' })
    })
  }
  return (
    <Screen>
      <PageHeader
        title="Apparence"
        icon={SETTING_ICONS.appearance}
        back={{ label: 'Réglages', href: '/settings' }}
      />
      <SettingsSection title="Thème">
        <ThemeTiles value={chosen} onChange={choose} />
      </SettingsSection>
    </Screen>
  )
}

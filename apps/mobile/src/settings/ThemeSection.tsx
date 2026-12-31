import { THEME_TITLE } from '@capi/shared/settings-list'
import { useState } from 'react'
import type { ThemeChoice } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { chooseTheme, useMe } from '#/lib/queries'
import { ThemeTiles } from '#/nav/ThemeTiles'
import { SettingsSection } from '#/settings/SettingsRows'
import { toast } from '#/ui/Toast'

/** Compte › Apparence (#1858): the theme, three pictures to tap. */
export function ThemeSection() {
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
    <SettingsSection title={THEME_TITLE}>
      <ThemeTiles value={chosen} onChange={choose} />
    </SettingsSection>
  )
}

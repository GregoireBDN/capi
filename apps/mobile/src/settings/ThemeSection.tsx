import { THEME_TITLE } from '@capi/shared/settings-list'
import { useRef, useState } from 'react'
import type { ThemeChoice } from '#/lib/device'
import { haptic } from '#/lib/haptics'
import { chooseTheme, useMe } from '#/lib/queries'
import { drawTheme } from '#/nav/ThemeFlood'
import { SettingsSection } from '#/settings/SettingsRows'
import { toast } from '#/ui/Toast'
import { SkyPicker } from './sky/SkyPicker'
import type { Landing } from './sky/SkyPicker'

/**
 * Compte › Apparence (#1858): the theme, a sky where the sun is pushed. The
 * new colours open from it once it has reached its place.
 */
export function ThemeSection() {
  const saved = useMe().data?.theme ?? 'auto'
  const [chosen, setChosen] = useState<ThemeChoice>(saved)
  const last = useRef(chosen)
  const choose = (theme: ThemeChoice, { from, inMs }: Landing) => {
    setChosen(theme)
    last.current = theme
    const drawn = new Promise((landed) => setTimeout(landed, inMs)).then(() =>
      // Another one was chosen meanwhile: that one alone is drawn.
      last.current === theme ? drawTheme(theme, from) : undefined,
    )
    chooseTheme(theme, drawn).catch(() => {
      haptic.refused()
      toast({ text: 'Thème gardé, sur ce téléphone seulement', tone: 'info' })
    })
  }
  return (
    <SettingsSection title={THEME_TITLE}>
      <SkyPicker value={chosen} onChange={choose} />
    </SettingsSection>
  )
}

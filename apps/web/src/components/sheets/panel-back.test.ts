import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const COMPONENTS = path.resolve(import.meta.dirname, '..')
/** ‹ of something else than a panel: a page, a month, the days. */
const NOT_A_PANEL = [
  'app-shell/PageBack.tsx',
  // « Précédent », beside « Suivant ».
  'bank-guide/BankGuideSheet.tsx',
  'dates/DayStrip.tsx',
  'dates/MonthHead.tsx',
  'month/MonthPicker.tsx',
  'month/MonthTitle.tsx',
  'month/YearTitle.tsx',
  // Out of Réglages, on top of the app's column.
  'settings/SettingsNav.tsx',
  'shared/TileBackBadge.tsx',
  // The « Code anti-oubli » alone, a blue screen of the welcome.
  'welcome/KeyScreen.tsx',
]

describe('‹ of the panels (#1707)', () => {
  it('is drawn by @capi/ui alone (SheetBar, PanelCorners)', () => {
    const drawn = readdirSync(COMPONENTS, { recursive: true, encoding: 'utf8' })
      .filter((file) => /(?<!\.test)\.tsx$/.test(file))
      .filter((file) => !NOT_A_PANEL.includes(file))
      .filter((file) =>
        /\bChevronLeft(Icon)?\b/.test(
          readFileSync(path.join(COMPONENTS, file), 'utf8'),
        ),
      )
    expect(drawn).toEqual([])
  })
})

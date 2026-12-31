import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = path.resolve(import.meta.dirname, '..')
/** ‹ of something else than a panel: a page of the app, a turn, a month. */
const NOT_A_PANEL = [
  'app/(onglets)/(menu)/documents/[documentId].tsx',
  'app/(onglets)/(menu)/filing/page.tsx',
  // « Précédent », beside « Suivant ».
  'app/guide-banque.tsx',
  'documents/Vault.tsx',
  'gallery/Frame.tsx',
  'nav/HeadBar.tsx',
  'review/YearParts.tsx',
  'salary/PayslipForm.tsx',
  'ui/Months.tsx',
  'ui/StepDock.tsx',
  'ui/TurnLine.tsx',
  'ui/WeekCard.tsx',
  // The « Code anti-oubli » alone, a blue screen of the welcome.
  'welcome/Stage.tsx',
]

describe('‹ of the panels (#1707)', () => {
  it('is drawn by PanelTop alone, at the same place everywhere', () => {
    const drawn = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.tsx') && !NOT_A_PANEL.includes(file))
      .filter((file) =>
        /\bChevronLeft\b/.test(readFileSync(path.join(SRC, file), 'utf8')),
      )
    expect(drawn).toEqual(['ui/PanelTop.tsx'])
  })
})

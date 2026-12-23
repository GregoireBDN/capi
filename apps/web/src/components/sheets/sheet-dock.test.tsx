import { Sheet, SheetBar, SheetContent, SheetDock, SheetSteps } from '@capi/ui'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

const STEPS = [
  { key: 'amount', label: '− 12,50 €', icon: <span /> },
  { key: 'category', label: 'Catégorie', icon: <span /> },
  { key: 'details', label: 'Détails', icon: <span /> },
]

function Editor({ side }: { side: 'editor' | 'center' }) {
  return (
    <Sheet open>
      <SheetContent side={side} aria-describedby={undefined}>
        <form>
          <SheetBar
            title="Ajouter une dépense"
            steps={<SheetSteps steps={STEPS} current="category" />}
          />
          <SheetDock>
            <input aria-label="Rechercher une catégorie" />
          </SheetDock>
        </form>
      </SheetContent>
    </Sheet>
  )
}

describe('bottom dock of a stepped editor (#1212, « A · Dock en bas »)', () => {
  it('puts the search and the steps under the thumb on a phone', async () => {
    render(<Editor side="editor" />)
    const search = await screen.findByLabelText('Rechercher une catégorie')
    const dock = document.querySelector('[data-slot=sheet-step-nav]')
    expect(dock).toContainElement(search)
    expect(dock?.querySelector('[data-slot=sheet-steps]')).toHaveAttribute(
      'data-dock',
    )
    // What the earlier steps chose, under the title.
    expect(document.querySelector('[data-slot=sheet-bar]')).toHaveTextContent(
      '− 12,50 €',
    )
  })

  it('leaves the search where it is written in a modal', async () => {
    render(<Editor side="center" />)
    const search = await screen.findByLabelText('Rechercher une catégorie')
    expect(search.closest('form')).not.toBeNull()
    expect(document.querySelector('[data-slot=sheet-step-nav]')).toBeNull()
  })
})

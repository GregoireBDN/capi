import { Sheet } from '@capi/ui'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HalfFormSheet, HalfSheetContent } from './half-form-sheet'
import { PanelPages } from './panel-pages'

afterEach(() => vi.restoreAllMocks())

describe('PanelPages', () => {
  it('shows the form in the same panel, never lower than the list (#1279)', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600)
    render(
      <Sheet open>
        <HalfSheetContent isMobile>
          <PanelPages>
            {(edit) => (
              <button
                onClick={() =>
                  edit((back) => (
                    <HalfFormSheet
                      open
                      onClose={back}
                      title="Valeur"
                      description="La valeur du jour."
                      loading={false}
                      onSubmit={back}
                    >
                      <input aria-label="Montant" />
                    </HalfFormSheet>
                  ))
                }
              >
                Une valeur
              </button>
            )}
          </PanelPages>
        </HalfSheetContent>
      </Sheet>,
    )
    const panel = screen.getByRole('dialog')
    await userEvent.click(screen.getByRole('button', { name: 'Une valeur' }))
    expect(screen.getAllByRole('dialog')).toEqual([panel])
    expect(screen.getByLabelText('Montant')).toBeInTheDocument()
    expect(panel.getAttribute('style')).toContain('600px')

    await userEvent.click(screen.getByRole('button', { name: 'Retour' }))
    expect(screen.queryByLabelText('Montant')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Une valeur' }),
    ).toBeInTheDocument()
  })
})

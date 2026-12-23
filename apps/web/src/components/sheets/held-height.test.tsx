import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HalfFormSheet } from './half-form-sheet'

afterEach(() => vi.restoreAllMocks())

/** An amount, and « Mois » whose list takes the form's place. */
function Budget({ tall, onClose }: { tall?: boolean; onClose: () => void }) {
  const [amount, setAmount] = useState('')
  const [picking, setPicking] = useState(false)
  return (
    <HalfFormSheet
      open
      onClose={onClose}
      title="Budget"
      description="Le budget du mois."
      loading={false}
      onSubmit={onClose}
      page={
        picking
          ? {
              title: 'Mois',
              tall,
              onBack: () => setPicking(false),
              content: <p>Les mois</p>,
            }
          : undefined
      }
    >
      <input
        aria-label="Montant"
        value={amount}
        onChange={(event) => setAmount(event.target.value)}
      />
      <button type="button" onClick={() => setPicking(true)}>
        Mois
      </button>
    </HalfFormSheet>
  )
}

describe('a page in place of a half panel’s form (#1308)', () => {
  it('keeps the panel as tall as the form', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(420)
    render(<Budget onClose={vi.fn()} />)
    const panel = screen.getByRole('dialog')
    expect(panel.style.minHeight).toBe('')
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    expect(screen.getByText('Les mois')).toBeInTheDocument()
    expect(panel.getAttribute('style')).toContain('420px')
  })

  it('still asks before losing what the form holds while the page is shown', async () => {
    const onClose = vi.fn()
    render(<Budget onClose={onClose} />)
    await userEvent.type(screen.getByLabelText('Montant'), '45')
    await userEvent.click(screen.getByRole('button', { name: 'Mois' }))
    await userEvent.keyboard('{Escape}')
    expect(
      await screen.findByRole('dialog', { name: /Abandonner/ }),
    ).toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })
})

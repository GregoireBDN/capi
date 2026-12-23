import { Sheet, SheetBar, SheetContent, SheetSteps } from '@capi/ui'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'

function Panel({
  children,
  unsaved,
  onClose,
}: {
  children: ReactNode
  unsaved?: boolean
  onClose: () => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <Sheet
      open={open}
      unsaved={unsaved}
      onOpenChange={(next) => {
        setOpen(next)
        onClose()
      }}
    >
      <SheetContent side="editor" aria-describedby={undefined}>
        <SheetBar title="Nouveau compte" />
        {children}
      </SheetContent>
    </Sheet>
  )
}

const question = () => screen.findByRole('dialog', { name: /Abandonner/ })

describe('closing a panel with something typed (#1308)', () => {
  it('closes at once when nothing was typed', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Panel onClose={onClose}>
        <input aria-label="Nom" defaultValue="Livret" />
      </Panel>,
    )
    await user.click(screen.getByLabelText('Nom'))
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('asks first: « Continuer » keeps the text, « Abandonner » closes', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Panel onClose={onClose}>
        <input aria-label="Nom" />
      </Panel>,
    )
    await user.type(screen.getByLabelText('Nom'), 'Livret')
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    await user.click(
      within(await question()).getByRole('button', { name: 'Continuer' }),
    )
    expect(onClose).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Nom')).toHaveValue('Livret')

    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    await user.click(
      within(await question()).getByRole('button', { name: 'Abandonner' }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    )
  })

  it.each([
    ['a text put back as it was', <input key="a" aria-label="Champ" />, true],
    ['a search', <input key="b" aria-label="Champ" type="search" />, false],
    [
      'a field saved as one leaves it',
      <input key="c" aria-label="Champ" data-saves-itself="" />,
      false,
    ],
  ])('does not ask for %s', async (_, field, erase) => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(<Panel onClose={onClose}>{field}</Panel>)
    await user.type(screen.getByLabelText('Champ'), 'a')
    if (erase) await user.clear(screen.getByLabelText('Champ'))
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not ask once the form was sent, the panel still open', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Panel onClose={onClose}>
        <form onSubmit={(event) => event.preventDefault()}>
          <input aria-label="Nom" />
        </form>
      </Panel>,
    )
    await user.type(screen.getByLabelText('Nom'), 'Livret{Enter}')
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('remembers what an earlier step of a stepped editor holds', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    function Steps() {
      const [step, setStep] = useState('one')
      return (
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setStep('two')
          }}
        >
          <SheetSteps
            current={step}
            onSelect={setStep}
            steps={[
              { key: 'one', label: 'Montant', icon: null },
              { key: 'two', label: 'Jour', icon: null },
            ]}
          />
          {step === 'one' ? <input aria-label="Montant" /> : <p>Le jour</p>}
        </form>
      )
    }
    render(
      <Panel onClose={onClose}>
        <Steps />
      </Panel>,
    )
    await user.type(
      screen.getByRole('textbox', { name: 'Montant' }),
      '12{Enter}',
    )
    await screen.findByText('Le jour')
    await user.keyboard('{Escape}')
    await question()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('leaves the question to a caller that asks by itself', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    render(
      <Panel onClose={onClose} unsaved={false}>
        <input aria-label="Nom" />
      </Panel>,
    )
    await user.type(screen.getByLabelText('Nom'), 'Livret')
    await user.click(screen.getByRole('button', { name: 'Fermer' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

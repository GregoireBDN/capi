import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BankGuideSheet } from './BankGuideSheet'

function open(bankName?: string) {
  const onDrop = vi.fn()
  const onClose = vi.fn()
  render(
    <BankGuideSheet
      open
      bankName={bankName}
      onClose={onClose}
      onDrop={onDrop}
    />,
  )
  return { onDrop, onClose, panel: within(screen.getByRole('dialog')) }
}

describe('BankGuideSheet', () => {
  it('asks the bank first, then draws its screens one by one', async () => {
    const user = userEvent.setup()
    const { panel, onDrop, onClose } = open()
    expect(panel.getByText('Ta banque ?')).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: /BoursoBank/ }))
    expect(panel.getByText('Sur le site')).toBeInTheDocument()
    expect(panel.getByRole('img', { name: /Dessin.*BoursoBank/ })).toBeVisible()
    expect(panel.getByText('Dessin')).toBeInTheDocument()

    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(
      panel.getByText(/Exporter des opérations/, { selector: 'strong' }),
    ).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(panel.getByText(/Rechercher/, { selector: 'strong' })).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    await user.click(panel.getByRole('button', { name: 'Suivant' }))

    // The last screen is Capi's own: its key hands over to the file picker.
    expect(panel.getByRole('img', { name: /Capi/ })).toBeVisible()
    expect(onDrop).not.toHaveBeenCalled()
    await user.click(panel.getByRole('button', { name: 'Déposer un relevé' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onDrop).toHaveBeenCalledOnce()
  })

  it('opens on the guide of the account’s bank, to confirm until tried', async () => {
    const user = userEvent.setup()
    const { panel } = open('CIC Est')
    expect(panel.getByText('À confirmer')).toBeInTheDocument()
    expect(panel.getByRole('link', { name: 'pilotkine.fr' })).toHaveAttribute(
      'rel',
      expect.stringContaining('noopener'),
    )
    // ‹ from the first screen goes to the banks.
    await user.click(panel.getByRole('button', { name: 'Retour' }))
    expect(panel.getByText('Ta banque ?')).toBeInTheDocument()
  })

  it('has one screen for a bank without a guide', async () => {
    const user = userEvent.setup()
    const { panel } = open('Banque inconnue')
    await user.click(panel.getByRole('button', { name: 'Autre banque' }))
    expect(panel.getByText(/Télécharger/, { selector: 'strong' })).toBeVisible()
    expect(
      panel.getByRole('button', { name: 'Déposer un relevé' }),
    ).toBeVisible()
  })

  it('draws no image and calls no bank', () => {
    const { panel } = open('CIC')
    expect(
      document.querySelector('dialog img, [role=dialog] img[src]'),
    ).toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
    expect(panel.getByRole('img', { name: /Dessin/ })).toBeVisible()
  })
})

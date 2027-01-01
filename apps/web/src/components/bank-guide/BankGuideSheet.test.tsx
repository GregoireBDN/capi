import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { BankGuideSheet } from './BankGuideSheet'

function open(bankName?: string) {
  const onDrop = vi.fn()
  const onClose = vi.fn()
  const onFiles = vi.fn()
  render(
    <BankGuideSheet
      open
      bankName={bankName}
      onClose={onClose}
      onDrop={onDrop}
      onFiles={onFiles}
    />,
  )
  return { onDrop, onClose, onFiles, panel: within(screen.getByRole('dialog')) }
}

describe('BankGuideSheet', () => {
  it('asks the bank first, then draws its screens one by one', async () => {
    const user = userEvent.setup()
    const { panel, onDrop, onClose } = open()
    expect(panel.getByText('Ta banque ?')).toBeInTheDocument()
    await user.click(panel.getByRole('button', { name: /BoursoBank/ }))
    // Two paths: the place is asked first, then its steps alone.
    await user.click(panel.getByRole('button', { name: 'Sur le site' }))
    expect(panel.getByText('Sur le site')).toBeInTheDocument()
    expect(
      panel.getByRole('img', { name: /Dessin.*site BoursoBank/ }),
    ).toBeVisible()
    // No badge on the drawing (the owner, 2026-12-29).
    expect(panel.queryByText('Dessin')).toBeNull()

    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(
      panel.getByText(/Exporter les opérations/, { selector: 'strong' }),
    ).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(panel.getByText(/Exporter/, { selector: 'strong' })).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))

    // The last screen is Capi's own: its key hands over to the file picker.
    expect(
      panel.getByRole('button', { name: 'Choisir mon fichier' }),
    ).toBeVisible()
    expect(onDrop).not.toHaveBeenCalled()
    await user.click(panel.getByRole('button', { name: 'Déposer un relevé' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onDrop).toHaveBeenCalledOnce()
  })

  it('asks site or app first for a bank with both, and ‹ comes back to it', async () => {
    const user = userEvent.setup()
    const { panel } = open('BoursoBank')
    expect(panel.queryByRole('img')).toBeNull()
    await user.click(panel.getByRole('button', { name: 'Dans l’appli' }))
    expect(
      panel.getByRole('img', { name: /Dessin.*appli BoursoBank.*compte/ }),
    ).toBeVisible()
    // An app has no link to open; whether the path was tried is not said.
    expect(panel.queryByRole('link')).toBeNull()
    expect(panel.queryByText(/testé|confirmer/i)).toBeNull()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(panel.getByRole('img', { name: /loupe/ })).toBeVisible()
    // « Précédent » goes one screen back, down to the choice of the place.
    await user.click(panel.getByRole('button', { name: 'Précédent' }))
    expect(panel.getByRole('img', { name: /compte/ })).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Précédent' }))
    expect(panel.getByRole('button', { name: 'Sur le site' })).toBeVisible()
  })

  it('opens on the guide of the account’s bank, with a link to the bank’s site', async () => {
    const user = userEvent.setup()
    const { panel } = open('CIC Est')
    await user.click(panel.getByRole('button', { name: 'Sur le site' }))
    expect(panel.getByText('Sur le site')).toBeInTheDocument()
    // A plain link to the bank's own site, opened apart.
    const link = panel.getByRole('link', { name: 'Ouvrir cic.fr' })
    expect(link).toHaveTextContent(/^Ouvrir$/)
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    // ‹ from the first screen goes to the place, then to the banks.
    await user.click(panel.getByRole('button', { name: 'Retour' }))
    expect(panel.getByRole('button', { name: 'Dans l’appli' })).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Retour' }))
    expect(panel.getByText('Ta banque ?')).toBeInTheDocument()
  })

  it('leads to the PDF where the bank’s app has no CSV', async () => {
    const user = userEvent.setup()
    const { panel } = open('CIC')
    await user.click(panel.getByRole('button', { name: 'Dans l’appli' }))
    for (let step = 0; step < 5; step++)
      await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(panel.getByText('extrait.pdf')).toBeVisible()
    expect(panel.getByText('PDF')).toBeInTheDocument()
  })

  it('takes the file dropped on its last screen, or picks one with a touch', async () => {
    const user = userEvent.setup()
    const { panel, onDrop, onClose, onFiles } = open('Banque inconnue')
    const file = new File(['date;amount'], 'releve.csv', { type: 'text/csv' })
    const dataTransfer = { types: ['Files'], files: [file] }
    // Before the last screen, nothing takes it.
    fireEvent.drop(document.body, { dataTransfer })
    expect(onFiles).not.toHaveBeenCalled()

    await user.click(panel.getByRole('button', { name: 'Autre banque' }))
    const zone = panel.getByRole('button', { name: 'Choisir mon fichier' })
    fireEvent.dragOver(zone, { dataTransfer })
    expect(panel.getByText('Lâche-le ici')).toBeVisible()
    // Beside the zone too: the browser never leaves Capi to open the file.
    expect(fireEvent.drop(document.body, { dataTransfer })).toBe(false)
    expect(onFiles).toHaveBeenCalledExactlyOnceWith([file])
    expect(onClose).toHaveBeenCalledOnce()
    expect(onDrop).not.toHaveBeenCalled()
  })

  it('opens the file picker from the zone', async () => {
    const user = userEvent.setup()
    const { panel, onDrop } = open('Banque inconnue')
    await user.click(panel.getByRole('button', { name: 'Autre banque' }))
    await user.click(panel.getByRole('button', { name: 'Choisir mon fichier' }))
    expect(onDrop).toHaveBeenCalledOnce()
  })

  it('finds a bank by its name, and says the quiet line under a step', async () => {
    const user = userEvent.setup()
    const { panel } = open()
    await user.type(panel.getByRole('searchbox'), 'epargne')
    expect(panel.queryByRole('button', { name: /BoursoBank/ })).toBeNull()
    await user.click(panel.getByRole('button', { name: /Caisse d’Épargne/ }))
    // Its site alone has a path: the other place goes through it.
    expect(panel.getByText('Passe par le site')).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Sur le site' }))
    expect(panel.getByText(/Fonctionnalités avancées/)).toBeVisible()
    await user.click(panel.getByRole('button', { name: 'Suivant' }))
    expect(panel.queryByText(/Fonctionnalités avancées/)).toBeNull()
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

  it('shows the bank’s logo from Capi’s own files, and calls no bank', async () => {
    const user = userEvent.setup()
    const { panel } = open('CIC')
    await user.click(panel.getByRole('button', { name: 'Sur le site' }))
    const images = [...document.querySelectorAll('[role=dialog] img')]
    expect(images.map((image) => image.getAttribute('src'))).toEqual([
      '/banks/cic.png',
    ])
    // Beside the name, never in the drawing.
    expect(document.querySelector('[role=img] img')).toBeNull()
    expect(document.querySelector('iframe')).toBeNull()
    expect(panel.getByRole('img', { name: /Dessin/ })).toBeVisible()
  })
})

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ImportSuccess } from './ImportSuccess'
import { account, pendingDetail, renderWithClient } from './test-fixtures'

const fileDocument = vi.hoisted(() => vi.fn())
vi.mock('#/components/documents', () => ({
  fileDocument,
  documentErrorMessage: () => 'Erreur',
}))
vi.mock('#/lib/modules', () => ({ useModuleOn: () => true }))
vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children }: { to: string; children: ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}))

const outcome = {
  detail: {
    ...pendingDetail,
    status: 'committed' as const,
    preview: null,
    counts: { ...pendingDetail.counts, inserted: 1, duplicates: 18 },
  },
  forReview: 0,
  columns: [0.2, 1],
}

describe('ImportSuccess', () => {
  it('says what was added, and keeps the PDF in the vault (#789)', async () => {
    fileDocument.mockResolvedValue({})
    renderWithClient(
      <ImportSuccess
        outcome={outcome}
        account={account}
        file={new File(['%PDF'], 'releve.pdf')}
        onAnother={vi.fn()}
      />,
    )
    expect(
      screen.getByRole('heading', { name: '1 opération ajoutée' }),
    ).toBeVisible()
    expect(screen.getByText(/18 y étaient déjà/)).toBeVisible()
    expect(screen.queryByText('À revoir')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Garder le PDF' }))
    expect(
      await screen.findByRole('link', { name: 'Dans le coffre' }),
    ).toHaveAttribute('href', '/documents')
  })

  it('keeps « Suivant » and the operations while others wait', async () => {
    const onAnother = vi.fn()
    renderWithClient(
      <ImportSuccess
        outcome={outcome}
        anotherLabel="Suivant"
        onAnother={onAnother}
      />,
    )
    expect(
      screen.getByRole('link', { name: 'Voir les opérations' }),
    ).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Suivant' }))
    expect(onAnother).toHaveBeenCalledOnce()
  })
})

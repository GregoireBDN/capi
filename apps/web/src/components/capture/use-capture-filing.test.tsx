import { ConfirmDialog } from '@capi/ui'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CaptureInboxLineDto } from '#/api/types.gen'
import { useCaptureFiling } from './use-capture-filing'

const deleteCapture = vi.hoisted(() => vi.fn())
vi.mock('./queries', () => ({
  confirmCapture: vi.fn(),
  deleteCapture,
  fileAlways: vi.fn(),
  keepCapture: vi.fn(),
  refreshAfterCapture: vi.fn(),
}))

/** Synthetic data only. */
const LINE = { id: 'l1', merchant: 'Café test' } as CaptureInboxLineDto

function Panel() {
  const { askDelete, deleting } = useCaptureFiling(() => {})
  return (
    <>
      <button onClick={() => askDelete(LINE)}>Le paiement</button>
      <ConfirmDialog {...deleting} />
    </>
  )
}

async function ask() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Panel />
    </QueryClientProvider>,
  )
  await userEvent.click(screen.getByText('Le paiement'))
}

describe('useCaptureFiling', () => {
  beforeEach(() => deleteCapture.mockReset().mockResolvedValue(undefined))

  it('asks before a payment is deleted, as the app does (#1555)', async () => {
    await ask()
    expect(deleteCapture).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Supprimer' }))
    expect(deleteCapture).toHaveBeenCalledExactlyOnceWith('l1')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('keeps it when the question is refused', async () => {
    await ask()
    await userEvent.click(screen.getByRole('button', { name: 'Annuler' }))
    expect(deleteCapture).not.toHaveBeenCalled()
  })
})

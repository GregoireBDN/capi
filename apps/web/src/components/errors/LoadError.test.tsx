import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ApiRequestError } from '#/lib/queries'
import { LoadError } from './LoadError'

describe('LoadError', () => {
  it('tries again, and never shows the error’s own message', async () => {
    const onRetry = vi.fn().mockResolvedValue(undefined)
    render(
      <LoadError
        error={new ApiRequestError(500, 'Internal detail')}
        onRetry={onRetry}
      />,
    )
    expect(
      screen.getByRole('heading', { name: 'Une erreur est survenue' }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Internal detail/)).not.toBeInTheDocument()

    const button = screen.getByRole('button', { name: 'Réessayer' })
    fireEvent.click(button)
    expect(onRetry).toHaveBeenCalledOnce()
    await vi.waitFor(() => expect(button).toBeEnabled())
  })

  it('names what no longer exists and offers the way back only', () => {
    render(
      <LoadError
        error={new ApiRequestError(404, 'Not found')}
        onRetry={vi.fn()}
        goneTitle="Compte introuvable"
        fallback={<a href="/accounts">Mes comptes</a>}
      />,
    )
    expect(
      screen.getByRole('heading', { name: 'Compte introuvable' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Mes comptes' })).toBeVisible()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('takes a second action beside « Réessayer »', () => {
    render(
      <LoadError
        error={new TypeError('Load failed')}
        onRetry={vi.fn()}
        secondary={<button type="button">Noter une dépense</button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Hors ligne' })).toBeVisible()
    expect(
      screen.getByRole('button', { name: 'Noter une dépense' }),
    ).toBeVisible()
  })
})

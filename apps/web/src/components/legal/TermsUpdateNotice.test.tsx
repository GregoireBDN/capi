import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TermsUpdateNotice } from './TermsUpdateNotice'

const accept = vi.fn()
const refresh = vi.fn()

vi.mock('#/api', () => ({
  profileControllerAcceptTerms: (...args: unknown[]) => accept(...args),
}))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => ({ refresh }) }))

describe('TermsUpdateNotice (#761)', () => {
  beforeEach(() => {
    accept.mockReset()
    refresh.mockReset()
  })

  it('records the new terms and closes', async () => {
    accept.mockResolvedValue({ data: {} })
    render(<TermsUpdateNotice />)
    expect(screen.getByText('Conditions mises à jour')).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Lire' }).getAttribute('href'),
    ).toBe('/conditions')
    fireEvent.click(screen.getByRole('button', { name: 'J’accepte' }))
    await waitFor(() => expect(refresh).toHaveBeenCalled())
    expect(accept).toHaveBeenCalledTimes(1)
    await waitFor(() =>
      expect(screen.queryByText('Conditions mises à jour')).toBeNull(),
    )
  })

  it('keeps them for next time when the server refuses', async () => {
    accept.mockResolvedValue({ error: { statusCode: 500 } })
    render(<TermsUpdateNotice />)
    fireEvent.click(screen.getByRole('button', { name: 'J’accepte' }))
    await waitFor(() =>
      expect(screen.queryByText('Conditions mises à jour')).toBeNull(),
    )
    expect(refresh).not.toHaveBeenCalled()
  })
})

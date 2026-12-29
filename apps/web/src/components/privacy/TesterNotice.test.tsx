import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TesterNotice } from './TesterNotice'

const api = vi.hoisted(() => ({ usageControllerRefuse: vi.fn() }))
vi.mock('#/api', () => api)
const auth = vi.hoisted(() => ({
  user: null as Record<string, unknown> | null,
  refresh: vi.fn(),
}))
vi.mock('#/lib/auth-context', () => ({ useAuth: () => auth }))
const toast = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))

const TESTER = {
  testerSince: '2026-12-20T09:00:00.000Z',
  usageRefusedAt: null,
}
const theSwitch = () =>
  screen.getByRole('switch', { name: /Aider à améliorer Capi/ })

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = TESTER
  auth.refresh.mockResolvedValue(undefined)
  api.usageControllerRefuse.mockResolvedValue({ error: undefined })
})

describe('TesterNotice (#1523)', () => {
  it('shows nothing to someone who is not a tester', () => {
    auth.user = { testerSince: null, usageRefusedAt: null }
    const { container } = render(<TesterNotice />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says what is seen and what never is, and takes a no', async () => {
    render(<TesterNotice />)
    expect(screen.getByText(/votre prénom/)).toHaveTextContent(
      /Jamais vos comptes ni vos montants/,
    )
    expect(theSwitch()).toBeChecked()
    fireEvent.click(theSwitch())
    expect(theSwitch()).not.toBeChecked()
    expect(api.usageControllerRefuse).toHaveBeenCalledWith(
      expect.objectContaining({ body: { refused: true } }),
    )
    await waitFor(() => expect(auth.refresh).toHaveBeenCalled())
  })

  it('counts again once turned back on', () => {
    auth.user = { ...TESTER, usageRefusedAt: '2026-12-29T09:00:00.000Z' }
    render(<TesterNotice />)
    expect(theSwitch()).not.toBeChecked()
    fireEvent.click(theSwitch())
    expect(api.usageControllerRefuse).toHaveBeenCalledWith(
      expect.objectContaining({ body: { refused: false } }),
    )
  })

  it('goes back and says so when it was not saved', async () => {
    api.usageControllerRefuse.mockResolvedValue({ error: {} })
    render(<TesterNotice />)
    fireEvent.click(theSwitch())
    await waitFor(() => expect(toast.error).toHaveBeenCalled())
    expect(theSwitch()).toBeChecked()
    expect(auth.refresh).not.toHaveBeenCalled()
  })
})

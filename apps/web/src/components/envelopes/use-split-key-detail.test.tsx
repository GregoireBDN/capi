import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountEnvelopesDto, EnvelopeSummaryDto } from '#/api'
import { AccountDetails } from '#/components/account-core'
import { ModulesProvider } from '#/lib/modules'
import { useSplitKeyDetail } from './use-split-key-detail'

const api = vi.hoisted(() => ({
  envelopesControllerList: vi.fn(),
  envelopesControllerForAccount: vi.fn(),
}))
vi.mock('#/api', () => api)
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const ok = <T,>(data: T) => ({ data, response: { ok: true, status: 200 } })

const split = {
  accountId: 'account-1',
  envelopes: [],
  splitKey: [{ envelopeId: 'trip', basisPoints: 2_000 }],
  freeBasisPoints: 8_000,
} as unknown as AccountEnvelopesDto

const trip = {
  id: 'trip',
  name: 'Vacances',
  icon: 'plane',
  color: null,
} as unknown as EnvelopeSummaryDto

function Page({ writable }: { writable: boolean }) {
  const key = useSplitKeyDetail('account-1', writable)
  return (
    <>
      <AccountDetails items={[key.detail]} />
      {key.panel}
    </>
  )
}

function page({ writable = true, moduleOn = true } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <ModulesProvider
        value={[{ id: 'envelopes', enabled: moduleOn }] as never}
      >
        <Page writable={writable} />
      </ModulesProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  api.envelopesControllerForAccount.mockResolvedValue(ok(split))
  api.envelopesControllerList.mockResolvedValue(ok([trip]))
})

describe('the row « Clé de répartition » (#1547)', () => {
  it('says what is set aside and opens the key', async () => {
    const user = userEvent.setup()
    page()
    const row = await screen.findByRole('button', {
      name: /Clé de répartition/,
    })
    expect(row).toHaveTextContent(/20\s%\smis de côté/)
    await user.click(row)
    const panel = await screen.findByRole('dialog', {
      name: 'Clé de répartition',
    })
    await waitFor(() => expect(panel).toHaveTextContent('Vacances'))
  })

  it('is absent without an envelope', async () => {
    api.envelopesControllerList.mockResolvedValue(ok([]))
    page()
    await waitFor(() => expect(api.envelopesControllerList).toHaveBeenCalled())
    expect(screen.queryByText('Clé de répartition')).toBeNull()
  })

  it.each([
    ['on an archived account', { writable: false }],
    ['while the module is off', { moduleOn: false }],
  ])('is absent %s, and reads nothing', (_, options) => {
    page(options)
    expect(screen.queryByText('Clé de répartition')).toBeNull()
    expect(api.envelopesControllerForAccount).not.toHaveBeenCalled()
  })
})

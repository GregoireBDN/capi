import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AssistantWordDto } from '#/api/types.gen'
import { WordsSettings } from './WordsSettings'

const api = vi.hoisted(() => ({
  ownWordsControllerList: vi.fn(),
  ownWordsControllerShops: vi.fn(),
  ownWordsControllerLearn: vi.fn(),
  ownWordsControllerForget: vi.fn(),
}))
vi.mock('#/api/sdk.gen', async (original) => ({
  ...(await original<object>()),
  ...api,
}))
vi.mock('./entries', async (original) => ({
  ...(await original<object>()),
  useSearchEntries: () => [],
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('#/lib/toast', () => ({ toast }))

const word = (rest: Partial<AssistantWordDto>): AssistantWordDto => ({
  id: 'w',
  word: 'la salle',
  kind: 'shop',
  thing: 'Basic-Fit',
  name: 'Basic-Fit',
  archived: false,
  ...rest,
})
const ok = (data?: unknown) => ({
  data,
  response: new Response(null, { status: 200 }),
})

const open = (...items: AssistantWordDto[]) => {
  api.ownWordsControllerList.mockResolvedValue(ok({ items }))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <WordsSettings />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  api.ownWordsControllerShops.mockResolvedValue(ok({ names: [] }))
  api.ownWordsControllerForget.mockResolvedValue(ok())
  api.ownWordsControllerLearn.mockResolvedValue(ok(word({})))
})
afterEach(cleanup)

/** Réglages › Mes mots (#1712). */
describe('WordsSettings', () => {
  it('lists each word with what it names, even put away', async () => {
    open(
      word({}),
      word({
        id: 'b',
        word: 'bagnole',
        kind: 'category',
        thing: 'c',
        name: 'Carburant',
        archived: true,
      }),
    )
    const rows = await screen.findAllByRole('listitem')
    expect(rows.map((row) => row.textContent.replace(/\s/g, ' '))).toEqual([
      '« la salle »Basic-Fit',
      '« bagnole »Carburant, dans les archives',
    ])
  })

  it('takes a word back at once, and gives it back', async () => {
    open(word({}))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Oublier « la salle »' }),
    )
    await waitFor(() => expect(toast.success).toHaveBeenCalled())
    expect(api.ownWordsControllerForget.mock.calls[0][0].path).toEqual({
      id: 'w',
    })
    const [said, { action }] = toast.success.mock.calls[0]
    expect(said).toBe('Mot oublié · la salle')
    action.onClick()
    await waitFor(() =>
      expect(api.ownWordsControllerLearn.mock.calls[0][0].body).toEqual({
        word: 'la salle',
        kind: 'shop',
        id: 'Basic-Fit',
      }),
    )
  })

  it('says where a word is taught while there is none', async () => {
    open()
    expect(await screen.findByText('Pas encore de mot')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Demander à Capi' })).toBeTruthy()
  })
})

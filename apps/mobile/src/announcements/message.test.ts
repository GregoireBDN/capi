import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askMessage, givenMessage, giveMessage, markMessage } from './message'

const api = vi.hoisted(() => ({
  announcementsControllerNext: vi.fn(),
  announcementsControllerView: vi.fn(),
}))
vi.mock('#/api', () => api)

const MESSAGE = {
  id: '00000000-0000-4000-8000-000000000001',
  kind: 'text',
  title: 'Bonjour',
  body: null,
  page: null,
  installUrl: null,
} as const

beforeEach(() => {
  vi.clearAllMocks()
  api.announcementsControllerNext.mockResolvedValue({
    data: { announcement: MESSAGE },
  })
})

describe('the admin’s message', () => {
  it('is asked once an opening, for the app', async () => {
    expect(await askMessage('a 2027-01-01')).toEqual(MESSAGE)
    expect(await askMessage('a 2027-01-01')).toEqual(MESSAGE)
    expect(api.announcementsControllerNext.mock.calls).toEqual([
      [{ body: { surface: 'app' } }],
    ])
  })

  it('is asked again on another day, and for someone else', async () => {
    await askMessage('b 2027-01-01')
    await askMessage('b 2027-01-02')
    await askMessage('c 2027-01-02')
    expect(api.announcementsControllerNext).toHaveBeenCalledTimes(3)
  })

  it('is nothing when the server does not answer', async () => {
    api.announcementsControllerNext.mockRejectedValue(new Error('offline'))
    expect(await askMessage('d 2027-01-01')).toBeNull()
  })

  it('goes to its screen, and a view not told breaks nothing', async () => {
    giveMessage(MESSAGE)
    expect(givenMessage()).toBe(MESSAGE)
    api.announcementsControllerView.mockRejectedValue(new Error('offline'))
    markMessage(MESSAGE, true)
    await Promise.resolve()
    expect(api.announcementsControllerView).toHaveBeenCalledWith({
      path: { id: MESSAGE.id },
      body: { done: true },
    })
  })
})

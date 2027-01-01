import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  askMessage,
  givenMessage,
  giveMessage,
  markMessage,
  pictureSize,
} from './message'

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
  image: null,
  installUrl: null,
  needsIos: null,
} as const

beforeEach(() => {
  vi.clearAllMocks()
  api.announcementsControllerNext.mockResolvedValue({
    data: { announcement: MESSAGE },
  })
})

describe('the admin’s message', () => {
  it('is asked once an opening, for the app', async () => {
    expect(await askMessage('a 2027-01-01', 27)).toEqual(MESSAGE)
    expect(await askMessage('a 2027-01-01', 27)).toEqual(MESSAGE)
    expect(api.announcementsControllerNext.mock.calls).toEqual([
      [{ body: { surface: 'app', ios: 27 } }],
    ])
  })

  it('is asked again on another day, and for someone else', async () => {
    await askMessage('b 2027-01-01', 27)
    await askMessage('b 2027-01-02', 27)
    await askMessage('c 2027-01-02', 27)
    expect(api.announcementsControllerNext).toHaveBeenCalledTimes(3)
  })

  it('is nothing when the server does not answer', async () => {
    api.announcementsControllerNext.mockRejectedValue(new Error('offline'))
    expect(await askMessage('d 2027-01-01', 27)).toBeNull()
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

describe('the admin’s picture', () => {
  const phone = { width: 390, height: 844 }

  it('is drawn whole, by its width or by the room in height', () => {
    expect(pictureSize({ width: 700, height: 350 }, phone)).toEqual({
      width: 350,
      height: 175,
    })
    const tall = pictureSize({ width: 600, height: 1200 }, phone)
    expect(tall.height).toBeCloseTo(844 * 0.44)
    expect(tall.width).toBeCloseTo(tall.height / 2)
  })

  it('is never made larger than it is', () => {
    const small = { width: 120, height: 80 }
    expect(pictureSize(small, phone)).toEqual(small)
  })
})

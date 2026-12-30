import { describe, expect, it } from 'vitest'
import { PICTURE_RETRY_DELAYS_MS, pictureRetryDelay } from './picture'

describe('pictureRetryDelay', () => {
  it('waits longer before each new try', () => {
    const waits = PICTURE_RETRY_DELAYS_MS.map((_, attempt) =>
      pictureRetryDelay(attempt),
    )
    expect(waits).toEqual([2_000, 8_000, 30_000, 60_000])
  })

  it('stops by itself: after the last wait, only the network coming back asks again', () => {
    expect(pictureRetryDelay(PICTURE_RETRY_DELAYS_MS.length)).toBeUndefined()
  })
})

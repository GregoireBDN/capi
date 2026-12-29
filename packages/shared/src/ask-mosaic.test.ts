import { describe, expect, it } from 'vitest'
import { mosaicMarks, mosaicRows } from './ask-mosaic'

const shapes = (...off: string[]) =>
  mosaicRows((id) => !off.includes(id)).map(({ tiles }) =>
    tiles.map(({ page, wide }) => (wide ? `${page} wide` : page)),
  )

describe('the mosaic of examples (#1670)', () => {
  it('opens on a wide tile, then by two, the last one wide', () => {
    expect(shapes()).toEqual([
      ['/transactions wide'],
      ['/budget', '/subscriptions'],
      ['/accounts', '/owed'],
      ['/assistants wide'],
    ])
  })

  it('leaves no hole when pages are switched off', () => {
    expect(shapes('assistant')).toEqual([
      ['/transactions wide'],
      ['/budget', '/subscriptions'],
      ['/accounts', '/owed'],
    ])
    expect(shapes('assistant', 'subscriptions')).toEqual([
      ['/transactions wide'],
      ['/budget', '/accounts'],
      ['/owed wide'],
    ])
  })

  it('shows the user’s own subscriptions, those with a logo first', () => {
    const item = {
      icon: null,
      status: 'confirmed',
      isSubscription: true,
      direction: 'debit',
    }
    const marks = mosaicMarks([
      { ...item, name: 'Club de yoga' },
      { ...item, name: 'Netflix' },
      { ...item, name: 'Loyer', isSubscription: false },
      { ...item, name: 'Spotify', status: 'suggested' },
      { ...item, name: 'Spotify' },
    ])
    expect(marks.map(({ name }) => name)).toEqual([
      'Netflix',
      'Spotify',
      'Club de yoga',
    ])
    expect(marks[0].brand?.slug).toBe('netflix')
    expect(marks[2].brand).toBeNull()
  })
})

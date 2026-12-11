import { describe, expect, it } from 'vitest'
import { driveBackPath, isDriveMessage, withoutDriveMarks } from './protocol'

const ORIGIN = 'https://capi.test'

describe('Drive frame messages (#898)', () => {
  it('takes only its own messages, with real file ids', () => {
    expect(isDriveMessage({ source: 'capi-drive', kind: 'consent' })).toBe(true)
    expect(isDriveMessage({ source: 'capi-drive', kind: 'cancel' })).toBe(true)
    expect(
      isDriveMessage({
        source: 'capi-drive',
        kind: 'picked',
        fileIds: ['1AbCdEf_-0123'],
      }),
    ).toBe(true)

    expect(isDriveMessage({ kind: 'consent' })).toBe(false)
    expect(isDriveMessage({ source: 'capi-drive', kind: 'other' })).toBe(false)
    expect(
      isDriveMessage({ source: 'capi-drive', kind: 'picked', fileIds: [] }),
    ).toBe(false)
    expect(
      isDriveMessage({
        source: 'capi-drive',
        kind: 'picked',
        fileIds: ['../../x/y'],
      }),
    ).toBe(false)
    expect(
      isDriveMessage({
        source: 'capi-drive',
        kind: 'picked',
        fileIds: Array.from({ length: 21 }, (_, i) => `1AbCdEfGh${i}x`),
      }),
    ).toBe(false)
  })
})

describe('the trip to Google and back', () => {
  it('comes back to the same page, marked for the screen that asked', () => {
    expect(driveBackPath(`${ORIGIN}/import`, ORIGIN, 'import')).toBe(
      '/import?depuis=import',
    )
    expect(
      driveBackPath(
        `${ORIGIN}/accounts/42?onglet=a&drive=erreur&depuis=old`,
        ORIGIN,
        'crypto-x',
      ),
    ).toBe('/accounts/42?onglet=a&depuis=crypto-x')
  })

  it('takes the marks off once back', () => {
    const url = withoutDriveMarks(
      `${ORIGIN}/import?drive=ouvert&depuis=import&x=1`,
      ORIGIN,
    )
    expect(`${url.pathname}${url.search}`).toBe('/import?x=1')
  })
})

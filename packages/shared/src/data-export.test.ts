import { describe, expect, it } from 'vitest'
import { exportCount, fileNameOf } from './data-export'

describe('fileNameOf', () => {
  it('reads the name the API gives', () => {
    expect(fileNameOf('attachment; filename="capi-2026-01-02.zip"')).toBe(
      'capi-2026-01-02.zip',
    )
  })
  it('falls back without one', () => {
    expect(fileNameOf(null)).toBe('capi.zip')
  })
})

it('writes a dash until the count is known', () => {
  expect(exportCount(undefined)).toBe('–')
  expect(exportCount(0)).toBe('0')
})

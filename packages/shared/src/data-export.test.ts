import { describe, expect, it } from 'vitest'
import {
  EXPORT_KINDS,
  exportCount,
  exportCountLabel,
  exportName,
  exportSince,
  fileNameOf,
} from './data-export'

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

it('reads a tile aloud, with its word', () => {
  expect(exportCountLabel(EXPORT_KINDS[0], 1248)).toBe('1\u202f248 opérations')
  expect(exportCountLabel(EXPORT_KINDS[1], 1)).toBe('1 compte')
})

describe('exportSince', () => {
  it('names the month of the first operation, as a calendar date', () => {
    expect(exportSince('2024-03-01')).toBe('Depuis mars 2024')
    expect(exportSince('2025-12-31')).toBe('Depuis décembre 2025')
  })
  it('says nothing with no operation or an unreadable day', () => {
    expect(exportSince(null)).toBeNull()
    expect(exportSince(undefined)).toBeNull()
    expect(exportSince('2024-13-01')).toBeNull()
  })
})

it('names a tile, in the singular for one', () => {
  expect(exportName(EXPORT_KINDS[0], 1248)).toBe('Opérations')
  expect(exportName(EXPORT_KINDS[1], 1)).toBe('Compte')
  expect(exportName(EXPORT_KINDS[1], undefined)).toBe('Comptes')
})

import { describe, expect, it } from 'vitest'
import {
  addedWords,
  committedDetails,
  continuityLines,
  countsText,
  EMPTY_CHOICES,
  pdfTitle,
  previewLabel,
  previewSections,
  previewTotals,
} from './import-preview'
import type { PreviewRow } from './import-preview'

/** Synthetic rows only. */
const row = (lineNumber: number, change: Partial<PreviewRow> = {}) => ({
  index: lineNumber - 2,
  lineNumber,
  amountCents: -1000,
  status: 'new' as const,
  categoryId: null,
  needsReview: false,
  manualMatch: null,
  ...change,
})

const rows: PreviewRow[] = [
  row(5, { status: 'duplicate' }),
  row(3, { status: 'conflict', amountCents: -2500 }),
  row(2),
  row(4, { manualMatch: { expected: null } }),
  row(6, { manualMatch: { expected: { name: 'Salle de sport' } } }),
]

const counts = {
  new: 3,
  duplicates: 1,
  conflicts: 1,
  issues: 2,
  inserted: 3,
  skipped: 1,
}

describe('the preview', () => {
  it('sorts the lines by kind, in the file’s order', () => {
    const lines = (list: PreviewRow[]) => list.map((item) => item.lineNumber)
    const sections = previewSections(rows)
    expect(lines(sections.conflicts)).toEqual([3])
    expect(lines(sections.found)).toEqual([4])
    // A charge expected by a subscription is a new line, not a merge.
    expect(lines(sections.news)).toEqual([2, 6])
    expect(lines(sections.duplicates)).toEqual([5])
  })

  it('adds up what will be imported, a kept duplicate too', () => {
    expect(previewTotals(rows, EMPTY_CHOICES)).toEqual({
      netCents: -3000,
      merged: 1,
    })
    const choices = {
      ...EMPTY_CHOICES,
      conflicts: { 3: 'import' as const },
      unlinked: { 4: true },
    }
    expect(previewTotals(rows, choices)).toEqual({ netCents: -5500, merged: 0 })
  })

  it('says what the file holds', () => {
    expect(countsText(counts, 1)).toBe(
      '2 à corriger · 1 doublon ? · 1 à fusionner · 2 nouvelles · 1 déjà là',
    )
    expect(countsText({ ...counts, new: 0, issues: 0, conflicts: 0 }, 0)).toBe(
      '0 nouvelle · 1 déjà là',
    )
    expect(
      previewLabel(
        {
          accountName: 'Compte test',
          periodStart: '2026-02-01',
          periodEnd: '2026-02-28',
        },
        '2026',
      ),
    ).toBe('Compte test · 1 → 28 févr.')
  })

  it('says where the balances stop following, and nothing when they do', () => {
    const gap = {
      lineNumber: 4,
      expectedCents: 10_000,
      actualCents: 8_800,
      fromDate: '2026-03-03',
      toDate: '2026-03-04',
    }
    const report = {
      checked: true,
      ok: false,
      gaps: [gap],
      openingMismatch: gap,
    }
    expect(
      continuityLines(report).map((line) => line.replace(/\s/g, ' ')),
    ).toEqual([
      'Avant le 4 mars · écart -12,00 €',
      '3 → 4 mars · écart -12,00 €',
    ])
    expect(continuityLines({ ...report, ok: true })).toEqual([])
    expect(continuityLines({ ...report, checked: false })).toEqual([])
  })

  it('says how the import ended', () => {
    expect(committedDetails(counts)).toBe(
      '1 y était déjà · 1 écartée · 2 lignes illisibles',
    )
    expect([0, 1, 2].map(addedWords)).toEqual([
      'opération ajoutée',
      'opération ajoutée',
      'opérations ajoutées',
    ])
    expect(pdfTitle('Releve mars.pdf')).toBe('Releve mars')
    expect(pdfTitle('.pdf', 'Document')).toBe('Document')
  })
})

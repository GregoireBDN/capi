import { describe, expect, it } from 'vitest'
import { isPdf, pdfTitle } from './ImportSuccess'

describe('Garder le PDF (#789)', () => {
  it('offers it for a PDF only', () => {
    expect(isPdf(new File(['%PDF'], 'releve.PDF'))).toBe(true)
    expect(
      isPdf(new File(['%PDF'], 'releve', { type: 'application/pdf' })),
    ).toBe(true)
    expect(isPdf(new File(['a;b'], 'releve.csv', { type: 'text/csv' }))).toBe(
      false,
    )
  })

  it('names the document after its file', () => {
    expect(pdfTitle(new File([''], 'Releve mars.pdf'))).toBe('Releve mars')
    expect(pdfTitle(new File([''], '.pdf'))).toBe('Relevé')
  })
})

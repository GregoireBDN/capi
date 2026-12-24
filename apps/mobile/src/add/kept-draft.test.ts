import { describe, expect, it } from 'vitest'
import { newDraft } from './draft'
import { draftOf, draftText } from './kept-draft'

const TODAY = '2026-12-24'

describe('a draft kept on the phone', () => {
  it('keeps nothing of an empty panel', () => {
    expect(draftText(newDraft(TODAY))).toBeNull()
  })

  it('comes back as it was typed, its day included', () => {
    const typed = {
      ...newDraft('2026-12-20'),
      amount: '12,5',
      label: 'Boulangerie',
      payer: { contactId: null, name: 'Camille' },
    }
    expect(draftOf(draftText(typed), TODAY)).toEqual(typed)
  })

  it('reads nothing from a text that is not a draft', () => {
    expect(draftOf(null, TODAY)).toBeNull()
    expect(draftOf('{', TODAY)).toBeNull()
    expect(draftOf('{"version":0,"draft":{"amount":"3"}}', TODAY)).toBeNull()
    expect(draftOf('{"version":1,"draft":{"amount":3}}', TODAY)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import {
  draftBody,
  draftChanged,
  draftError,
  editorDraft,
} from './envelope-editor'

const envelope = {
  name: 'Vacances',
  icon: null,
  color: '#e87ba4',
  targetCents: 1_200_00,
  dueDate: '2027-07-01',
  categoryIds: ['c1'],
}

describe('an envelope’s editor draft', () => {
  it('starts from the envelope', () => {
    expect(editorDraft(envelope)).toEqual({
      name: 'Vacances',
      icon: 'piggy-bank',
      color: '#e87ba4',
      target: '1200',
      dueDate: '2027-07-01',
      categoryIds: ['c1'],
    })
  })

  it('needs a name, and a real amount when one is typed', () => {
    const draft = editorDraft(envelope)
    expect(draftError(draft, false)).toBeNull()
    expect(draftError({ ...draft, name: '  ' }, false)).toBe('Indiquez un nom.')
    expect(draftError({ ...draft, target: '0' }, false)).toBe(
      'Montant visé invalide.',
    )
    expect(draftError({ ...draft, target: '' }, false)).toBeNull()
    // An itemised envelope's target is its lines.
    expect(draftError({ ...draft, target: '0' }, true)).toBeNull()
  })

  it('sends the target only without an estimate', () => {
    const draft = { ...editorDraft(envelope), name: ' Été ', target: '' }
    expect(draftBody(draft, false)).toMatchObject({
      name: 'Été',
      targetCents: null,
      dueDate: '2027-07-01',
    })
    expect(draftBody(draft, true)).not.toHaveProperty('targetCents')
  })

  it('knows when something was changed', () => {
    const draft = editorDraft(envelope)
    expect(draftChanged(draft, envelope)).toBe(false)
    expect(draftChanged({ ...draft, categoryIds: [] }, envelope)).toBe(true)
  })
})

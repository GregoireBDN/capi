import { describe, expect, it } from 'vitest'
import {
  editedValue,
  keptValue,
  leavingQuestion,
  needsConnection,
  pendingFieldsOf,
  pendingLine,
  refusedText,
  sentText,
  sentValue,
  unreachableStatus,
} from './offline-queue'
import type { KeepableAdd, PendingFields } from './offline-queue'

/** An entry noted without a network (#1294, #1353). Synthetic data. */

const fields: PendingFields = {
  amountCents: 1250,
  kind: 'expense',
  direction: 'out',
  categoryId: 'category',
  bookingDate: '2026-12-23',
  label: null,
  accountId: 'account',
  isOneOff: false,
  note: null,
}

const adding: KeepableAdd = {
  amountCents: 1250,
  kind: 'expense',
  direction: 'out',
  categoryId: '',
  date: '2026-12-23',
  label: '  Boulangerie fictive ',
  accountId: 'account',
  isOneOff: false,
  note: ' ',
  transferTo: null,
  paidBy: null,
  share: null,
}

describe('an entry that waits', () => {
  it('remembers whether the server may already hold it', () => {
    expect(keptValue(fields, false, 5).sentAt).toBeNull()
    const sent = keptValue(fields, true, 5)
    expect(sent).toMatchObject({ sentAt: 0, edits: 0, addedAt: 5 })
    // Corrected after it left: the row there is to correct too.
    const edited = editedValue(sent, { ...fields, amountCents: 900 })
    expect(edited).toMatchObject({ edits: 1, sentAt: 0, refusal: null })
    expect(sentValue(edited).sentAt).toBe(0)
    expect(sentValue(keptValue(fields, false)).sentAt).toBe(0)
  })

  it('keeps the fields the API takes, trimmed', () => {
    expect(pendingFieldsOf(adding)).toEqual({
      ...fields,
      categoryId: null,
      label: 'Boulangerie fictive',
    })
  })

  it('says what cannot wait', () => {
    expect(needsConnection(adding, false)).toBeNull()
    expect(needsConnection({ ...adding, transferTo: {} }, false)).toBe(
      'Un virement',
    )
    expect(needsConnection({ ...adding, share: {} }, false)).toBe('Le partage')
    expect(needsConnection(adding, true)).toBe('Le justificatif')
  })

  it('reads as a row, out or in', () => {
    const entry = { fields, refusal: null }
    expect(pendingLine(entry, 'Courses', '2026-12-25')).toEqual({
      name: 'Courses',
      under: '23 déc.',
      refused: false,
      signedCents: -1250,
    })
    const refused = {
      fields: { ...fields, direction: 'in' as const, label: 'Remboursement' },
      refusal: { status: 400, message: 'categoryId must be a UUID' },
    }
    expect(pendingLine(refused, undefined, '2026-12-25')).toMatchObject({
      name: 'Remboursement',
      under: 'Catégorie ?',
      refused: true,
      signedCents: 1250,
    })
  })

  it('tells no answer from a refusal', () => {
    expect([null, 502, 503, 504].every(unreachableStatus)).toBe(true)
    expect([400, 401, 500].some(unreachableStatus)).toBe(false)
  })

  it('counts in words', () => {
    expect(sentText(1)).toBe('1 opération envoyée')
    expect(sentText(3)).toBe('3 opérations envoyées')
    expect(refusedText(2)).toBe('2 opérations à corriger avant l’envoi')
    expect(leavingQuestion(2).title).toBe('2 opérations en attente')
  })
})

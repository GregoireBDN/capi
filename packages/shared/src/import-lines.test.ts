import { describe, expect, it } from 'vitest'
import {
  bankWaitingTitle,
  conflictReasonFr,
  ignoredTitle,
  lineFixBody,
  lineFixErrors,
  startLineFix,
} from './import-lines'

const issue = (message: string) => ({ message, cells: null })

describe('conflictReasonFr', () => {
  it('says a bank read and a file match by day and amount alone (#1521)', () => {
    expect(conflictReasonFr('Same amount, same day')).toBe(
      'Même montant, même jour',
    )
  })
})

describe('bankWaitingTitle', () => {
  it('says an operation the bank has not confirmed is waiting', () => {
    expect(bankWaitingTitle([issue('Unknown status')])).toBe(
      '1 opération en attente',
    )
    expect(
      bankWaitingTitle([issue('Unknown status'), issue('unknown status')]),
    ).toBe('2 opérations en attente')
  })

  it('says not read as soon as one was left out for another reason', () => {
    expect(
      bankWaitingTitle([issue('Unknown status'), issue('Invalid date')]),
    ).toBe('2 opérations non lues')
  })
})

describe('a line typed by hand (#433)', () => {
  const read = {
    bookingDate: '2026-11-30',
    valueDate: '2026-12-01',
    amountCents: -1250,
    balanceAfterCents: 104210,
    rawLabel: 'CB BOULANGERIE',
  }

  it('starts from what the file gave, an amount out and a balance in', () => {
    expect(startLineFix(read)).toEqual({
      date: '2026-11-30',
      label: 'CB BOULANGERIE',
      amount: { amount: '12,50', sign: 'out' },
      balance: { amount: '1042,10', sign: 'in' },
    })
    expect(startLineFix(null)).toEqual({
      date: '',
      label: '',
      amount: { amount: '', sign: 'out' },
      balance: { amount: '', sign: 'in' },
    })
  })

  it('says what each required field lacks', () => {
    expect(lineFixErrors(startLineFix(null))).toEqual({
      date: 'Indiquez la date.',
      amount: 'Indiquez le montant.',
      label: 'Indiquez le libellé.',
    })
    const typed = { ...startLineFix(read), label: '   ' }
    expect(lineFixErrors(typed)).toEqual({
      date: null,
      amount: null,
      label: 'Indiquez le libellé.',
    })
    expect(lineFixBody(typed, read)).toBeNull()
  })

  it('sends signed cents, the label trimmed and the file’s value date', () => {
    const draft = {
      date: '2026-11-29',
      label: '  CB BOULANGERIE DU PORT ',
      amount: { amount: '12,5', sign: 'out' as const },
      balance: { amount: '', sign: 'in' as const },
    }
    expect(lineFixBody(draft, read)).toEqual({
      bookingDate: '2026-11-29',
      valueDate: '2026-12-01',
      amountCents: -1250,
      balanceAfterCents: null,
      rawLabel: 'CB BOULANGERIE DU PORT',
    })
  })

  it('sends a credit and an overdrawn balance with their signs', () => {
    const draft = {
      date: '2026-11-29',
      label: 'VIR SALAIRE',
      amount: { amount: '1800', sign: 'in' as const },
      balance: { amount: '20,05', sign: 'out' as const },
    }
    expect(lineFixBody(draft, null)).toEqual({
      bookingDate: '2026-11-29',
      valueDate: null,
      amountCents: 180000,
      balanceAfterCents: -2005,
      rawLabel: 'VIR SALAIRE',
    })
  })
})

describe('ignoredTitle', () => {
  it('counts columns, and says otherwise once a line is among them', () => {
    expect(ignoredTitle(['Solde'])).toBe('1 colonne ignorée')
    expect(ignoredTitle(['Solde', 'Ligne'])).toBe('2 colonnes ignorées')
    for (const name of ['ligne 1', 'lignes 1 à 7', '2 lignes de titres']) {
      expect(ignoredTitle([name, 'Solde'])).toBe('Pas importé de ce fichier')
    }
  })
})

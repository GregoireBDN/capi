import { describe, expect, it } from 'vitest'
import {
  formatBody,
  formatFields,
  formatInvalid,
  headerKey,
  sampleOf,
  startFormat,
} from './import-format'
import type { CsvInspection, SavedFormat } from './import-format'

const inspection: CsvInspection = {
  encoding: 'utf-8',
  delimiter: ';',
  headers: ['Jour', 'Intitulé', 'Sortie', 'Entrée', 'Solde_fin', 'Note'],
  sample: [['03/11/2026', 'CB BOULANGERIE', '12,50', '', '987,50', 'x']],
  suggestion: {
    decimalSeparator: ',',
    dateFormat: null,
    columns: { date: 'Jour', debit: 'Sortie', credit: 'Entrée' },
  },
}

const saved: SavedFormat = {
  name: 'Banque en ligne',
  encoding: 'windows-1252',
  decimalSeparator: '.',
  dateFormat: 'yyyy-mm-dd',
  columns: { date: 'jour', label: 'intitule', amount: 'sortie' },
}

describe('headerKey', () => {
  it('keys a header as the API does', () => {
    expect(headerKey('  Intitulé ')).toBe('intitule')
    expect(headerKey('Solde_fin  de Mois')).toBe('solde fin de mois')
  })
})

describe('startFormat', () => {
  it('starts from the guesses, two columns when debit and credit are', () => {
    expect(startFormat(inspection, { defaultName: 'Ma banque' })).toEqual({
      name: 'Ma banque',
      mode: 'debitCredit',
      mapping: {
        date: 'Jour',
        label: '',
        amount: '',
        debit: 'Sortie',
        credit: 'Entrée',
        balance: '',
        valueDate: '',
      },
      dateFormat: 'dd/mm/yyyy',
      decimal: ',',
      encoding: 'utf-8',
    })
  })

  it('starts from a saved format, by the file’s own header names', () => {
    const draft = startFormat(inspection, { saved })
    expect(draft).toMatchObject({
      name: 'Banque en ligne',
      mode: 'amount',
      dateFormat: 'yyyy-mm-dd',
      decimal: '.',
      encoding: 'windows-1252',
    })
    expect(draft.mapping).toMatchObject({
      date: 'Jour',
      label: 'Intitulé',
      amount: 'Sortie',
    })
  })
})

describe('formatInvalid', () => {
  const draft = startFormat(inspection, { defaultName: 'Ma banque' })
  const complete = {
    ...draft,
    mapping: { ...draft.mapping, label: 'Intitulé' },
  }

  it('asks for a name, then the required columns', () => {
    expect(formatInvalid({ ...complete, name: ' ' })).toBe(
      'Donnez un nom à ce format.',
    )
    expect(formatInvalid(draft)).toBe(
      'Choisissez la date, le libellé et le montant.',
    )
    expect(formatInvalid({ ...complete, mode: 'amount' })).toBe(
      'Choisissez la date, le libellé et le montant.',
    )
    expect(formatInvalid(complete)).toBeNull()
  })

  it('refuses a column chosen twice, among the fields of the mode only', () => {
    const twice = {
      ...complete,
      mapping: { ...complete.mapping, balance: 'Sortie' },
    }
    expect(formatInvalid(twice)).toBe('Une même colonne est choisie deux fois.')
    // The single amount column is not asked in this mode.
    const hidden = {
      ...complete,
      mapping: { ...complete.mapping, amount: 'Sortie' },
    }
    expect(formatInvalid(hidden)).toBeNull()
  })
})

describe('formatBody', () => {
  it('saves the file’s headers and the columns of the mode chosen', () => {
    const draft = startFormat(inspection, { defaultName: ' Ma banque ' })
    const body = formatBody(
      {
        ...draft,
        mapping: {
          ...draft.mapping,
          label: 'Intitulé',
          amount: 'Note',
          balance: 'Solde_fin',
        },
      },
      inspection,
    )
    expect(body).toEqual({
      name: 'Ma banque',
      headers: inspection.headers,
      encoding: 'utf-8',
      delimiter: ';',
      decimalSeparator: ',',
      dateFormat: 'dd/mm/yyyy',
      columns: {
        date: 'Jour',
        label: 'Intitulé',
        debit: 'Sortie',
        credit: 'Entrée',
        balance: 'Solde_fin',
        valueDate: undefined,
      },
    })
  })
})

describe('what the form shows', () => {
  it('asks the amount as one column or two', () => {
    expect(formatFields('amount')).toEqual([
      'date',
      'label',
      'amount',
      'balance',
      'valueDate',
    ])
    expect(formatFields('debitCredit')).toContain('credit')
  })

  it('says what the first line holds in a column', () => {
    expect(sampleOf(inspection, 'Intitulé')).toBe('CB BOULANGERIE')
    expect(sampleOf(inspection, 'Entrée')).toBe('')
    expect(sampleOf(inspection, 'Ailleurs')).toBe('')
  })
})

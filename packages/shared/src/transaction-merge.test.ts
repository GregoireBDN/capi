import { describe, expect, it } from 'vitest'
import {
  firstChoices,
  mergeAnswers,
  mergeFacts,
  mergeNote,
  mergeSideText,
} from './transaction-merge'
import type { MergeValue } from './transaction-merge'

const value = (over: Partial<MergeValue>): MergeValue => ({
  text: null,
  amountCents: null,
  repaidCents: null,
  direction: null,
  ...over,
})
const plain = (text: string) => text.replace(/\s/g, ' ')

describe('merging a planned operation with the bank’s', () => {
  it('says where each comes from and its day', () => {
    expect(mergeNote('expected', '2026-11-08')).toBe('Prévu · 8 nov.')
    expect(mergeNote('bank', '2026-11-09')).toBe('Banque · 9 nov.')
  })

  it('reads a share, a split and a mark as lines', () => {
    const facts = mergeFacts([
      {
        field: 'shares',
        values: [
          value({ text: 'Alex', amountCents: 1000, direction: 'owed_to_me' }),
          value({
            text: 'Sam',
            amountCents: 500,
            repaidCents: 200,
            direction: 'i_owe',
          }),
        ],
      },
      {
        field: 'category',
        values: [value({ text: 'Sport', amountCents: 2000 })],
      },
      { field: 'subscription', values: [value({ text: 'Salle' })] },
      { field: 'one_off', values: [value({})] },
    ]).map((fact) => [fact.label, plain(fact.value)])
    expect(facts).toEqual([
      ['Alex te doit', '10,00 €'],
      ['À rendre à Sam', '5,00 €, 2,00 € déjà rendus'],
      ['Sport', '20,00 €'],
      ['Abonnement', 'Salle'],
      ['Exceptionnelle', 'Oui'],
    ])
  })

  it('names both sides of a conflict, also without a text', () => {
    expect(mergeSideText('category', [value({ text: 'Sport' })], 'bank')).toBe(
      'Sport',
    )
    expect(mergeSideText('category', [value({})], 'bank')).toBe(
      'Sans catégorie',
    )
    expect(mergeSideText('receipt', [value({})], 'expected')).toBe(
      'Celui du prévu',
    )
  })

  it('keeps the planned values unless told otherwise, one answer each', () => {
    const conflicts = [
      { field: 'category' as const },
      { field: 'note' as const },
    ]
    const choices = { ...firstChoices(conflicts), note: 'bank' as const }
    expect(mergeAnswers(conflicts, choices)).toEqual([
      { field: 'category', keep: 'expected' },
      { field: 'note', keep: 'bank' },
    ])
  })
})

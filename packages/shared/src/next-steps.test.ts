import { describe, expect, it } from 'vitest'
import {
  addSteps,
  addedWords,
  changeStep,
  currentStep,
  dropStep,
  foundWords,
  replaceStep,
  shownStep,
  stepAfter,
  severalAccounts,
  stepLine,
  stepName,
  stepOfImport,
  stepsLeft,
  stepTitle,
} from './next-steps'
import type { NextItem, NextSteps } from './next-steps'

/** Synthetic names only. */
const pdf = (name: string) => ({ name, type: 'application/pdf' })
const statement = (
  month: string | null,
  change: Partial<Extract<NextItem, { kind: 'statement' }>> = {},
): NextItem => ({
  kind: 'statement',
  file: pdf(`${month}.pdf`),
  accountId: 'courant',
  month,
  rowCount: 38,
  ...change,
})
const payslip: NextItem = {
  kind: 'payslip',
  file: pdf('paie.pdf'),
  month: '2026-10',
}
const receipt: NextItem = {
  kind: 'kept',
  file: { name: 'Facture lave-linge.pdf' },
  receipt: true,
}
const names = {
  name: (id: string) => ({ courant: 'Compte test', livret: 'Livret test' })[id],
  several: false,
}
const start = (...items: NextItem[]) => addSteps(null, items)!
const titles = (list: NextSteps | null) =>
  list?.steps.map((step) => stepTitle(step, '2026-12'))
const now = (list: NextSteps) => {
  const step = currentStep(list)
  return step && stepTitle(step, '2026-12')
}

describe('the steps of « La suite » (#1648)', () => {
  it('a document only filed is done at once, on top', () => {
    const list = start(statement('2026-10'), payslip, receipt)
    expect(titles(list)).toEqual([
      'Facture lave-linge',
      'Relevé d’octobre',
      'Fiche de paie',
    ])
    expect(list.steps.map(({ done }) => done)).toEqual([true, false, false])
    expect(list.steps.map((step) => stepLine(step, names))).toEqual([
      'Avec son opération',
      '38 opérations',
      'Octobre',
    ])
    expect(now(list)).toBe('Relevé d’octobre')
  })

  it('a statement validated ticks its step and opens the next one', () => {
    let list = start(statement('2026-10'), statement('2026-11'))
    const { key } = currentStep(list)!
    list = changeStep(list, key, {
      importId: 'a',
      said: '21 nouvelles, 2 à décider',
    })
    expect(stepOfImport(list, 'a')?.key).toBe(key)
    expect(stepLine(currentStep(list)!, names)).toBe(
      '21 nouvelles, 2 à décider',
    )
    list = changeStep(list, key, { said: addedWords(21), done: true })
    expect(stepLine(list.steps[0], names)).toBe('21 opérations ajoutées')
    expect(now(list)).toBe('Relevé de novembre')
  })

  it('another step can be done first, then the first one left opens', () => {
    const list = start(statement('2026-10'), payslip)
    const chosen = { ...list, chosen: list.steps[1].key }
    expect(now(chosen)).toBe('Fiche de paie')
    const after = changeStep(chosen, chosen.chosen, { done: true })
    expect(stepLine(after.steps[1], names)).toBe('Ajoutée au salaire')
    expect(now(after)).toBe('Relevé d’octobre')
  })

  it('one at a time: those skipped come back at the end', () => {
    let list = start(statement('2026-10'), payslip, statement('2026-11'))
    const [first, second, third] = list.steps.map(({ key }) => key)
    expect(shownStep(list)?.key).toBe(first)
    // « Suivant » twice, then the last one is done.
    expect(stepAfter(list, first)?.key).toBe(second)
    list = changeStep({ ...list, chosen: third }, third, { done: true })
    expect(shownStep(list)?.key).toBe(first)
    list = changeStep(list, first, { done: true })
    expect(shownStep(list)?.key).toBe(second)
    expect(stepAfter(list, second)).toBeUndefined()
    // « Précédent »: one already done is shown again, and stays done.
    expect(shownStep({ ...list, chosen: first })?.done).toBe(true)
    list = changeStep(list, second, { done: true })
    expect(shownStep(list)).toBeUndefined()
  })

  it('left in the middle, the new documents come before those that wait', () => {
    let list = start(statement('2026-09'), statement('2026-10'))
    list = changeStep(list, list.steps[0].key, { done: true })
    list = addSteps(list, [statement('2026-11'), receipt])!
    expect(titles(list)).toEqual([
      'Relevé de septembre',
      'Facture lave-linge',
      'Relevé de novembre',
      'Relevé d’octobre',
    ])
    expect(new Set(list.steps.map(({ key }) => key)).size).toBe(4)
    expect(stepsLeft(list)?.count).toBe(2)
  })

  it('once all is done, new documents start another list', () => {
    let list = start(payslip)
    list = changeStep(list, list.steps[0].key, { done: true })
    expect(currentStep(list)).toBeUndefined()
    expect(stepsLeft(list)).toBeNull()
    expect(titles(addSteps(list, [statement('2026-11')]))).toEqual([
      'Relevé de novembre',
    ])
  })

  it('one given up leaves the list, the last one closes it', () => {
    const list = start(statement('2026-10'), payslip)
    const left = dropStep(list, list.steps[0].key)
    expect(titles(left)).toEqual(['Fiche de paie'])
    expect(dropStep(left!, left!.steps[0].key)).toBeNull()
  })

  it('a file looked at again gives its place to what it holds (#1888)', () => {
    const failed: NextItem = {
      kind: 'error',
      file: pdf('deux-comptes.pdf'),
      message: 'Pas de connexion',
      again: true,
    }
    const list = start(payslip, failed, statement('2026-08'))
    const chosen = { ...list, chosen: list.steps[1].key }
    const read = replaceStep(chosen, chosen.steps[1].key, [
      statement('2026-10'),
      statement('2026-09'),
    ])
    expect(titles(read)).toEqual([
      'Fiche de paie',
      'Relevé d’octobre',
      'Relevé de septembre',
      'Relevé d’août',
    ])
    expect(now(read)).toBe('Relevé d’octobre')
    expect(new Set(read.steps.map(({ key }) => key)).size).toBe(4)
    // Given up meanwhile: nothing comes back.
    expect(titles(replaceStep(list, 99, [payslip]))).toEqual(titles(list))
  })

  it('names the account once there are several, asks for it when unknown', () => {
    const list = start(
      statement('2026-10'),
      statement('2025-10', { accountId: 'livret' }),
      statement(null, { accountId: null }),
    )
    const several = severalAccounts(list)
    expect(several).toBe(true)
    expect(titles(list)).toEqual([
      'Relevé d’octobre',
      'Relevé d’octobre 2025',
      'Relevé',
    ])
    expect(list.steps.map((step) => stepName(step, '2026-12'))).toEqual([
      'Octobre',
      'Octobre 2025',
      'Relevé',
    ])
    expect(
      list.steps.map((step) => stepLine(step, { ...names, several })),
    ).toEqual(['Compte test', 'Livret test', 'Quel compte ?'])
  })

  it('says what a statement holds', () => {
    const row = (status: string, lineNumber: number) =>
      ({ status, lineNumber, amountCents: -100 }) as never
    expect(
      foundWords({
        rows: [row('new', 1), row('new', 2), row('conflict', 3)],
        missingExpected: [{}],
      }),
    ).toBe('2 nouvelles, 2 à décider')
    expect(foundWords({ rows: [row('duplicate', 1)] })).toBe('Rien de nouveau')
    expect(addedWords(0)).toBe('Rien de nouveau')
  })
})

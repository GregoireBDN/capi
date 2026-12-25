import { describe, expect, it } from 'vitest'
import { bankWaitingTitle } from './import-lines'

const issue = (message: string) => ({ message, cells: null })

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

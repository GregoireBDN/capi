import { describe, expect, it } from 'vitest'
import {
  isValidUnsubscribeToken,
  unsubscribeToken,
  unsubscribeUrl,
} from './unsubscribe'

const USER = '00000000-0000-4000-8000-000000000001'
const OTHER = '00000000-0000-4000-8000-000000000002'

describe('« Ne plus recevoir » links (#580)', () => {
  it('is signed for one user and one kind', () => {
    const token = unsubscribeToken(USER, 'repayment_requested')
    expect(isValidUnsubscribeToken(USER, 'repayment_requested', token)).toBe(
      true,
    )
    expect(isValidUnsubscribeToken(OTHER, 'repayment_requested', token)).toBe(
      false,
    )
    expect(isValidUnsubscribeToken(USER, 'budget_over', token)).toBe(false)
    expect(isValidUnsubscribeToken(USER, 'repayment_requested', 'x')).toBe(
      false,
    )
  })

  it('opens the web page, never the API', () => {
    const url = new URL(unsubscribeUrl(USER, 'budget_over'))
    expect(url.pathname).toBe('/ne-plus-recevoir')
    expect(url.searchParams.get('u')).toBe(USER)
    expect(url.searchParams.get('k')).toBe('budget_over')
    expect(
      isValidUnsubscribeToken(USER, 'budget_over', url.searchParams.get('t')!),
    ).toBe(true)
  })
})

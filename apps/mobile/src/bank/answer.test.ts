import { appReturnUrl } from '@capi/shared/bank-connection'
import { describe, expect, it } from 'vitest'
import { bankAnswer } from './answer'

describe('bankAnswer', () => {
  it('reads back what the web page handed over, digits kept as text', () => {
    const answer = { state: 'app.a-b_c', code: '00123 & 4/5=' }
    expect(bankAnswer(appReturnUrl(answer)!)).toEqual(answer)
  })

  it('has no code when the user refused at the bank', () => {
    expect(bankAnswer('capi://import/bank?state=app.abc')).toEqual({
      state: 'app.abc',
      code: null,
    })
  })

  it('is nothing without a state, or with a broken one', () => {
    expect(bankAnswer('capi://import/bank')).toBeNull()
    expect(bankAnswer('capi://import/bank?code=c')).toBeNull()
    expect(bankAnswer('capi://import/bank?state=%E0%A4%A')).toBeNull()
  })
})

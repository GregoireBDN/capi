import { describe, expect, it } from 'vitest'
import { ApiRequestError } from '#/lib/queries'
import { manualExpenseErrorMessage } from '#/components/transactions/manual-queries'

describe('manualExpenseErrorMessage', () => {
  it('tells how to delete an expense with a share repaid or let go (#438)', () => {
    const message = manualExpenseErrorMessage(
      new ApiRequestError(
        409,
        'A share already repaid or let go cannot be removed',
      ),
    )
    expect(message).toBe('Une part est déjà réglée : déliez-la d’abord')
  })

  it('keeps the generic message for another conflict', () => {
    expect(
      manualExpenseErrorMessage(new ApiRequestError(409, 'Something else')),
    ).toBe('Ça n’a pas marché, réessayez')
  })
})

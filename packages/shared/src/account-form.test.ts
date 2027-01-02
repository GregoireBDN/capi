import { describe, expect, it } from 'vitest'
import {
  createAccountBody,
  initialAccountValues,
  startLabel,
  startSnapshot,
  updateAccountBody,
  validateAccount,
} from './account-form'
import type { AccountFormValues } from './account-form'
import type { AccountKind } from './dashboard'

const TODAY = '2026-12-24'

const values = (
  type: AccountKind,
  over: Partial<AccountFormValues> = {},
): AccountFormValues => ({
  ...initialAccountValues(undefined, type, TODAY),
  ...over,
})

describe('validateAccount', () => {
  it('wants a name of at most 100 characters', () => {
    expect(
      validateAccount(values('checking', { name: ' ' }), TODAY, true),
    ).toEqual({ name: 'Indiquez un nom' })
    expect(
      validateAccount(
        values('checking', { name: 'a'.repeat(101) }),
        TODAY,
        true,
      ),
    ).toEqual({ name: '100 caractères maximum' })
    expect(validateAccount(values('checking'), TODAY, true)).toEqual({})
  })

  it('wants a new gift card’s amount, and a last day not passed', () => {
    expect(validateAccount(values('gift_card'), TODAY, true)).toEqual({
      value: 'Indiquez son montant',
    })
    expect(
      validateAccount(
        values('gift_card', { value: '50', expiresOn: '2026-12-01' }),
        TODAY,
        true,
      ),
    ).toEqual({ expiresOn: 'La date est passée' })
    // Its amount is set once: editing does not ask for it again.
    expect(validateAccount(values('gift_card'), TODAY, false)).toEqual({})
  })

  it('refuses a meal-voucher card starting below zero', () => {
    expect(
      validateAccount(values('meal_voucher', { value: '-5' }), TODAY, true),
    ).toEqual({ value: 'Le solde ne peut pas être négatif' })
  })

  it('wants an investment’s first value at a day not to come', () => {
    expect(
      validateAccount(
        values('life_insurance', { value: '1000', date: '2026-12-25' }),
        TODAY,
        true,
      ),
    ).toEqual({ date: 'La date ne peut pas être dans le futur' })
  })
})

describe('what is sent', () => {
  it('creates a « Solde seul » account with its first balance', () => {
    expect(
      createAccountBody(
        values('savings', {
          name: ' Livret ',
          follow: 'balance',
          value: '1 234,56',
        }),
      ),
    ).toEqual({
      name: 'Livret',
      type: 'savings',
      institution: null,
      balanceOnly: true,
      balanceCents: 123456,
    })
  })

  it('creates a gift card with its amount and last day', () => {
    expect(
      createAccountBody(
        values('gift_card', { value: '200', expiresOn: '2027-03-24' }),
      ),
    ).toMatchObject({ balanceCents: 20000, expiresOn: '2027-03-24' })
  })

  it('sends « Solde seul » only when it changes', () => {
    const account = { type: 'checking' as const, balanceOnly: false }
    expect(updateAccountBody(account, values('checking'))).toEqual({
      name: 'Compte courant',
      institution: null,
    })
    expect(
      updateAccountBody(account, values('checking', { follow: 'balance' })),
    ).toMatchObject({ balanceOnly: true })
  })

  it('only renames a crypto account', () => {
    expect(
      updateAccountBody(
        { type: 'crypto', balanceOnly: false },
        values('crypto', { name: 'Wallet', institution: 'x' }),
      ),
    ).toEqual({ name: 'Wallet' })
  })
})

describe('startSnapshot', () => {
  it('keeps a meal-voucher card’s balance at the end of yesterday', () => {
    expect(
      startSnapshot(values('meal_voucher', { value: '45,60' }), TODAY),
    ).toEqual({
      date: '2026-12-23',
      body: { valueCents: 4560, contributionsCents: null, note: null },
    })
  })

  it('keeps an investment’s value at its day, with what was invested', () => {
    expect(
      startSnapshot(
        values('life_insurance', {
          value: '12 000',
          date: '2026-11-30',
          contributions: '10 000',
        }),
        TODAY,
      ),
    ).toEqual({
      date: '2026-11-30',
      body: { valueCents: 1200000, contributionsCents: 1000000, note: null },
    })
  })

  it('has nothing for a bank account or an empty field', () => {
    expect(startSnapshot(values('checking', { value: '10' }), TODAY)).toBeNull()
    expect(startSnapshot(values('life_insurance'), TODAY)).toBeNull()
  })

  it('never keeps a value for a PEA or a compte-titres (#1955)', () => {
    for (const type of ['brokerage', 'securities'] as const) {
      // Typed on another type of account before this one was picked.
      const typed = values(type, { value: '12 000', date: '2026-11-30' })
      expect(startSnapshot(typed, TODAY)).toBeNull()
      expect(validateAccount(typed, TODAY, true)).toEqual({})
    }
  })
})

describe('startLabel', () => {
  it('says what a new account starts with', () => {
    expect(startLabel('checking')).toBe('Solde aujourd’hui')
    expect(startLabel('gift_card')).toBe('Montant')
    expect(startLabel('life_insurance')).toBe('Valeur')
    expect(startLabel('crypto')).toBeNull()
    expect(startLabel('brokerage')).toBeNull()
    expect(startLabel('securities')).toBeNull()
  })
})

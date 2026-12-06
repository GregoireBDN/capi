import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { describe, expect, it } from 'vitest'
import { UpdateEnvelopeDto } from '#/envelopes/dto/envelope.dto'
import { UpdateMonthCloseDto } from '#/month-close/dto/month-close.dto'
import { CreateOffsetDto } from '#/owed/dto/owed.dto'
import { SaveTransactionEditDto } from '#/transactions/edit/transaction-edit.dto'

/**
 * `null` or the wrong shape where a body expects an object or an array
 * (#823): each was a 500 before, a 400 naming the field now, as the global
 * `ValidationPipe` sees it. Fields where `null` means something keep it.
 */
async function refused(
  dto: new () => object,
  body: Record<string, unknown>,
): Promise<string[]> {
  const errors = await validate(plainToInstance(dto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  })
  return errors.map((error) => error.property)
}

describe('null and wrong shapes in bodies (#823)', () => {
  it('refuses null for a nested object that cannot be null', async () => {
    for (const field of ['changes', 'manual', 'shares', 'repayments'])
      expect(await refused(SaveTransactionEditDto, { [field]: null })).toEqual([
        field,
      ])
  })

  it('refuses an array where a nested object is expected', async () => {
    for (const field of ['changes', 'shares', 'envelope', 'split'])
      expect(await refused(SaveTransactionEditDto, { [field]: [] })).toEqual([
        field,
      ])
  })

  it('keeps null where it means something (detach, end the split)', async () => {
    expect(
      await refused(SaveTransactionEditDto, { envelope: null, split: null }),
    ).toEqual([])
    expect(await refused(SaveTransactionEditDto, {})).toEqual([])
  })

  it('refuses null for a list or a name that is only replaced', async () => {
    expect(await refused(CreateOffsetDto, { items: null })).toEqual(['items'])
    expect(await refused(CreateOffsetDto, {})).toEqual([])
    expect(await refused(UpdateEnvelopeDto, { categoryIds: null })).toEqual([
      'categoryIds',
    ])
    expect(await refused(UpdateEnvelopeDto, { name: null })).toEqual(['name'])
    expect(await refused(UpdateEnvelopeDto, { archived: null })).toEqual([
      'archived',
    ])
    expect(await refused(UpdateEnvelopeDto, { icon: null })).toEqual([])
    expect(await refused(UpdateMonthCloseDto, { acknowledged: null })).toEqual([
      'acknowledged',
    ])
    expect(await refused(UpdateMonthCloseDto, { notes: null })).toEqual([])
  })
})

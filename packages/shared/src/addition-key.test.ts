import { expect, it } from 'vitest'
import { createAdditionKey } from './addition-key'

function keys() {
  let made = 0
  return createAdditionKey(() => `key-${++made}`)
}

it('keeps its key while the addition is the same', () => {
  const key = keys()
  expect(key.of({ amountCents: 1250 })).toBe('key-1')
  expect(key.of({ amountCents: 1250 })).toBe('key-1')
})

it('takes another key once the addition is changed', () => {
  const key = keys()
  key.of({ amountCents: 1250 })
  expect(key.of({ amountCents: 1350 })).toBe('key-2')
})

it('takes another key once the addition is written', () => {
  const key = keys()
  key.of({ amountCents: 1250 })
  key.added()
  expect(key.of({ amountCents: 1250 })).toBe('key-2')
})

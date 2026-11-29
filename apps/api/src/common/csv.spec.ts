import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { amount, csvAmount, csvText, text, toCsv } from './csv'

/** The code below the first doc comment of a file. */
const code = (path: string) => {
  const source = readFileSync(path, 'utf8')
  return source.slice(source.indexOf('*/\n') + 3)
}

describe('API CSV cells (#548)', () => {
  it('runs the very code of the web app’s csv.ts', () => {
    expect(code(join(__dirname, 'csv.ts'))).toBe(
      code(join(__dirname, '../../../web/src/lib/csv.ts')),
    )
  })

  it('neutralises formulas and writes cents with a decimal comma', () => {
    expect(csvText('=1+1')).toBe(`"'=1+1"`)
    expect(csvText('-VIR')).toBe(`"'-VIR"`)
    expect(csvAmount(-123456)).toBe('-1234,56')
    expect(csvAmount(5)).toBe('0,05')
    expect(toCsv([[text('a;b'), amount(-1)]])).toBe('"a;b";-0,01\r\n')
  })
})

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { describe, expect, it } from 'vitest'
import { AskAssistantDto, AssistantInsteadDto } from '#/assistant/dto/ask.dto'
import { AssistantSubjectDto } from '#/assistant/dto/subject.dto'
import { CreateEnvelopeDto } from '#/envelopes/dto/envelope.dto'
import { CreateFuelShareDto } from '#/fuel/dto/fuel.dto'
import { RoadKmInputDto } from '#/fuel/routing/routing.dto'

/** The fields the global `ValidationPipe` would refuse, nested ones as `a.b`. */
async function refused(
  dto: new () => object,
  body: Record<string, unknown>,
): Promise<string[]> {
  const errors = await validate(plainToInstance(dto, body), {
    whitelist: true,
    forbidNonWhitelisted: true,
  })
  return errors.flatMap((error) =>
    error.children?.length
      ? error.children.map((child) => `${error.property}.${child.property}`)
      : [error.property],
  )
}

const POINT = { lon: 2.35, lat: 48.85 }
const WRONG = [null, [], 'texte', 12, true]

/** One valid body per nested field, the field itself left to the test. */
const FIELDS: [string, new () => object, Record<string, unknown>, string][] = [
  ['instead', AskAssistantDto, { question: 'solde' }, 'instead'],
  ['previous', AskAssistantDto, { question: 'solde' }, 'previous'],
  ['account of instead', AssistantInsteadDto, {}, 'account'],
  ['period of instead', AssistantInsteadDto, {}, 'period'],
  ['estimate', CreateEnvelopeDto, { name: 'Voyage' }, 'estimate'],
  ['from', RoadKmInputDto, { to: POINT }, 'from'],
  ['to', RoadKmInputDto, { from: POINT }, 'to'],
]

describe('a nested object of the wrong type is refused (#1748)', () => {
  it.each(FIELDS)('%s', async (_name, dto, body, field) => {
    for (const value of WRONG)
      expect(await refused(dto, { ...body, [field]: value })).toContain(field)
  })

  it('one level down: the period inside instead', async () => {
    for (const value of WRONG)
      expect(
        await refused(AskAssistantDto, {
          question: 'solde',
          instead: { period: value },
        }),
      ).toEqual(['instead.period'])
  })

  it('the period of a subject is an object or null, never an array', async () => {
    const wrong = async (value: unknown) =>
      (await refused(AssistantSubjectDto, { period: value })).includes('period')
    expect(await wrong([])).toBe(true)
    expect(await wrong('texte')).toBe(true)
    expect(await wrong(null)).toBe(false)
    expect(await wrong({ from: '2026-11-01', to: '2026-11-30' })).toBe(false)
  })

  it('still takes the object, and the field left out', async () => {
    expect(await refused(AskAssistantDto, { question: 'solde' })).toEqual([])
    expect(
      await refused(AskAssistantDto, { question: 'solde', instead: {} }),
    ).toEqual([])
    expect(await refused(RoadKmInputDto, { from: POINT, to: POINT })).toEqual(
      [],
    )
    expect(
      await refused(CreateEnvelopeDto, {
        name: 'Voyage',
        estimate: { lines: [] },
      }),
    ).toEqual([])
  })
})

describe('a field a child DTO needs, optional on its parent (#1748)', () => {
  const SHARE = {
    contactId: '6f1c5a55-2f0e-4c7b-9d1e-0d6a1b2c3d4e',
    mode: 'half',
  }

  it('a fuel share is not created without its categories', async () => {
    expect(await refused(CreateFuelShareDto, SHARE)).toEqual(['categoryIds'])
    expect(
      await refused(CreateFuelShareDto, { ...SHARE, categoryIds: null }),
    ).toEqual(['categoryIds'])
    expect(
      await refused(CreateFuelShareDto, {
        ...SHARE,
        categoryIds: ['0b7e6c1a-3d2f-4e5a-8b9c-1a2b3c4d5e6f'],
      }),
    ).toEqual([])
  })
})

/** Every `*.dto.ts` of the API, as text. */
function dtoFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name)
    if (entry.isDirectory()) return dtoFiles(file)
    return entry.name.endsWith('.dto.ts') ? [file] : []
  })
}

/** The decorators above the `@ValidateNested(` at `index`: its own field's. */
function decoratorsAbove(lines: string[], index: number): string {
  let start = index
  while (start > 0 && lines[start - 1].trim() !== '') start--
  return lines.slice(start, index + 1).join('\n')
}

describe('no @ValidateNested() without a check of the type (#1748)', () => {
  const src = path.resolve(__dirname, '..')

  it('every nested field says object (@Nested, @IsObject) or list (@IsArray)', () => {
    const bare: string[] = []
    let seen = 0
    for (const file of dtoFiles(src)) {
      const lines = readFileSync(file, 'utf8').split('\n')
      lines.forEach((line, index) => {
        if (!line.includes('@ValidateNested(')) return
        seen++
        const block = decoratorsAbove(lines, index)
        const each = /each:\s*true/.test(line)
        const checked = each ? /@IsArray\(/ : /@IsObject\(/
        if (!checked.test(block))
          bare.push(`${path.relative(src, file)}:${index + 1}`)
      })
    }
    expect(seen).toBeGreaterThan(20)
    expect(bare).toEqual([])
  })
})

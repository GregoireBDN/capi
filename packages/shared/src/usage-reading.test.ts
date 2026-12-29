import { describe, expect, it } from 'vitest'
import {
  allMinutes,
  baseOf,
  blocksOf,
  daysTogether,
  gesturesOf,
  journeyOf,
  needOf,
  readingOf,
  screensOf,
  testersOf,
  timeOf,
} from './usage-reading'
import type { TesterUsage, UsageFigures } from './usage-reading'

const TODAY = '2026-12-29'
const ago = (n: number) =>
  new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86_400_000)
    .toISOString()
    .slice(0, 10)

/** An invented tester: joined and added their figures `joined` days ago. */
function person(
  joined: number | null,
  minutes: Record<number, number> = {},
  more: Partial<TesterUsage> = {},
): TesterUsage {
  return {
    id: `t${joined}`,
    name: 'Camille',
    invitedOn: ago(joined ?? 9),
    joinedOn: joined === null ? null : ago(joined),
    figuresOn: joined === null ? null : ago(joined),
    refused: false,
    days: Object.entries(minutes).map(([n, m]) => ({
      day: ago(Number(n)),
      platform: 'app',
      seconds: m * 60,
    })),
    blocks: [],
    ...more,
  }
}
const figures = (
  testers: readonly TesterUsage[],
  counts: UsageFigures['counts'] = [],
): UsageFigures => ({ today: TODAY, testers, counts })
const read = (
  id: Parameters<typeof readingOf>[0],
  testers: readonly TesterUsage[],
) => readingOf(id, testersOf(figures(testers)), TODAY)
const times = (n: number, one: TesterUsage) =>
  Array.from({ length: n }, () => one)

const refusedFile = (n: number, count = 1): TesterUsage['blocks'][number] => ({
  day: ago(n),
  block: 'statement_refused',
  screen: 'statements',
  cause: 'format_unknown',
  times: count,
})

describe('testersOf', () => {
  const step = (usage: TesterUsage) => testersOf(figures([usage]))[0].step

  it('reads the step from the account, then from the days', () => {
    expect(step(person(null))).toBe(0)
    expect(step(person(9, { 9: 4, 2: 4 }, { figuresOn: null }))).toBe(1)
    expect(step(person(9, { 9: 4 }))).toBe(2)
    expect(step(person(9, { 9: 4, 8: 1 }))).toBe(3)
    expect(step(person(16, { 16: 4, 3: 1 }))).toBe(3)
    expect(step(person(16, { 16: 4, 2: 1 }))).toBe(4)
  })

  it('adds the devices of a day, and keeps a minute for a short visit', () => {
    const [tester] = testersOf(
      figures([
        person(
          3,
          {},
          {
            days: [
              { day: ago(1), platform: 'app', seconds: 90 },
              { day: ago(1), platform: 'web_phone', seconds: 90 },
              { day: ago(0), platform: 'web_computer', seconds: 5 },
              { day: ago(40), platform: 'app', seconds: 6000 },
            ],
          },
        ),
      ]),
    )
    expect(tester.minutes).toHaveLength(14)
    expect(tester.minutes.slice(-3)).toEqual([0, 3, 1])
    expect(tester).toMatchObject({ platform: 'app', lastDay: ago(0) })
    // Every date is kept, past the two weeks the figures look at.
    expect(tester.days).toEqual([
      { day: ago(40), minutes: 100 },
      { day: ago(1), minutes: 3 },
      { day: ago(0), minutes: 1 },
    ])
    expect(allMinutes(tester)).toBe(104)
  })

  it('says what stops someone, and forgets it once they went on', () => {
    const stop = (usage: TesterUsage) => testersOf(figures([usage]))[0].stop
    const noFigures = { figuresOn: null, blocks: [refusedFile(3)] }
    expect(stop(person(4, { 3: 2 }, noFigures))).toMatchObject({
      block: 'statement_refused',
    })
    expect(stop(person(4, { 3: 2 }, { blocks: [refusedFile(3)] }))).toBeNull()
    // Came back since, then stopped coming for another reason.
    expect(stop(person(12, { 9: 2 }, { blocks: [refusedFile(10)] }))).toBeNull()
    // Not seen since.
    expect(
      stop(person(12, { 9: 2 }, { blocks: [refusedFile(9)] })),
    ).toMatchObject({ cause: 'format_unknown' })
  })
})

describe('readingOf', () => {
  const here = person(25, { 25: 5, 3: 5, 1: 5 })
  const absent = person(25, { 25: 5 })

  it.each([
    [0, 0, 'early'],
    [1, 0, 'early'],
    [2, 0, 'early'],
    [3, 0, 'good'],
    // One person short is never « Ça bloque ».
    [2, 2, 'watch'],
    [5, 5, 'watch'],
    [4, 6, 'stuck'],
    [6, 4, 'good'],
    [10, 10, 'watch'],
    [9, 11, 'stuck'],
  ] as const)('with %i here and %i absent: %s', (yes, no, verdict) => {
    const reading = read('active', [...times(yes, here), ...times(no, absent)])
    expect(reading.yes).toHaveLength(yes)
    expect(baseOf(reading)).toBe(yes + no)
    expect(reading.verdict).toBe(verdict)
  })

  it('never holds a recent arrival against the figure', () => {
    const fresh = person(1, { 1: 5 }, { figuresOn: null })
    const reading = read('figures', [...times(2, here), ...times(4, fresh)])
    expect(reading).toMatchObject({ goal: 5, verdict: 'early' })
    expect(reading.recent).toHaveLength(4)
    expect(reading.no).toHaveLength(0)
  })

  it('asks who stays only two weeks after the account', () => {
    const reading = read('stay', [
      here,
      absent,
      person(5, { 5: 3 }),
      person(null),
    ])
    expect(reading.yes).toHaveLength(1)
    expect(reading.no).toHaveLength(1)
    expect(reading.early).toHaveLength(1)
    expect(baseOf(reading)).toBe(2)
  })

  it('sets apart who refused, where only the counters can tell', () => {
    const refused = person(20, {}, { refused: true })
    expect(read('active', [here, refused])).toMatchObject({
      refused: [{ refused: true }],
      no: [],
    })
    expect(read('figures', [here, refused]).yes).toHaveLength(2)
  })

  it('goes from the invitation to the second week', () => {
    const steps = journeyOf(
      testersOf(figures([here, absent, person(null)])),
      TODAY,
    )
    expect(steps.map((s) => [s.id, s.yes.length, baseOf(s)])).toEqual([
      ['account', 2, 3],
      ['figures', 2, 3],
      ['back', 1, 3],
      ['stay', 1, 2],
    ])
  })
})

describe('blocksOf', () => {
  const blocks = (testers: readonly TesterUsage[]) => {
    const all = figures(testers)
    return blocksOf(all, testersOf(all))
  }

  it('ranks by people, and calls a lone case a lone case', () => {
    const slow = {
      ...refusedFile(1, 9),
      block: 'page_failed',
      screen: 'budget',
      cause: 'server_error',
    } as const
    const seen = blocks([
      person(9, { 9: 1 }, { blocks: [refusedFile(4, 2), slow] }),
      person(9, { 9: 1 }, { blocks: [refusedFile(2)] }),
      ...times(4, person(9, { 9: 1 })),
    ])
    expect(seen.map((b) => [b.id, b.kind, b.who.length, b.times])).toEqual([
      ['statement_refused', 'fix', 2, 3],
      ['page_failed', 'one', 1, 9],
    ])
    expect(seen[0].causes).toEqual([
      { cause: 'format_unknown', screen: 'statements', times: 3 },
    ])
  })

  it('leaves out the old ones, and the welcome of who went on', () => {
    const left = {
      ...refusedFile(3),
      block: 'welcome_left',
      screen: 'welcome',
      cause: 'at_bank',
    } as const
    expect(blocks([person(20, {}, { blocks: [refusedFile(14)] })])).toEqual([])
    expect(blocks([person(3, {}, { blocks: [left] })])).toEqual([])
    expect(
      blocks([person(3, {}, { figuresOn: null, blocks: [left] })]),
    ).toHaveLength(1)
  })
})

describe('timeOf', () => {
  it('gives the mean of those who came this week, nobody else', () => {
    const all = [
      person(9, { 1: 2 }),
      person(9, { 1: 5, 2: 5 }),
      person(9, { 3: 90 }),
      person(9, { 9: 400 }),
    ]
    expect(timeOf(testersOf(figures(all)))).toEqual({
      people: 3,
      mean: 34,
      least: 2,
      most: 90,
    })
    expect(timeOf([])).toMatchObject({ people: 0, mean: 0 })
  })
})

describe('daysTogether', () => {
  it('has every date since the first visit, today first, and who came', () => {
    const testers = testersOf(
      figures([person(9, { 3: 4 }), person(8, { 3: 6, 1: 2 }), person(null)]),
    )
    const days = daysTogether(testers, TODAY)
    expect(days.map(({ day, minutes }) => [day, minutes])).toEqual([
      [ago(0), 0],
      [ago(1), 2],
      [ago(2), 0],
      [ago(3), 10],
    ])
    expect(days[3].who.map(({ minutes }) => minutes)).toEqual([6, 4])
  })

  it('is today alone while nobody came', () => {
    expect(daysTogether(testersOf(figures([person(null)])), TODAY)).toEqual([
      { day: TODAY, minutes: 0, who: [] },
    ])
  })
})

describe('screensOf', () => {
  it('takes the best week and device, never the sum nor more than all', () => {
    const count = (
      week: string,
      platform: 'app' | 'web_phone',
      people: number,
    ) => ({ week, kind: 'screen', name: 'budget', platform, people }) as const
    const all = figures(
      [],
      [
        count('2026-12-21', 'app', 3),
        count('2026-12-21', 'web_phone', 2),
        count('2026-12-28', 'app', 1),
      ],
    )
    expect(screensOf(all, 8)[0]).toEqual({ name: 'budget', people: 3 })
    expect(screensOf(all, 2)[0].people).toBe(2)
    const names = screensOf(all, 8).map((row) => row.name)
    expect(names).toContain('salary')
    expect(names).not.toContain('sign_in')
    expect(gesturesOf(all, 8).every((r) => r.people === 0)).toBe(true)
  })
})

describe('needOf', () => {
  const need = (usage: TesterUsage) =>
    needOf(testersOf(figures([usage]))[0], TODAY)

  it('sorts people by what to do for them', () => {
    expect(need(person(null))).toBe('waiting')
    expect(need(person(1, { 1: 3 }, { figuresOn: null }))).toBe('fresh')
    expect(need(person(5, { 5: 3 }, { figuresOn: null }))).toBe('help')
    expect(
      need(person(1, { 1: 3 }, { figuresOn: null, blocks: [refusedFile(1)] })),
    ).toBe('help')
    expect(need(person(9, { 2: 3 }))).toBe('going')
    expect(need(person(12, { 12: 3 }))).toBe('gone')
    expect(need(person(12, {}, { refused: true }))).toBe('refused')
  })
})

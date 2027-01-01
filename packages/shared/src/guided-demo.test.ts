import { describe, expect, it, vi } from 'vitest'
import { CATEGORY_ICON_LABELS } from './category-icon-labels'
import { DEMO_STEPS, demoBeats, demoLasts } from './guided-demo'
import { demoAfter, demoOpens, playDemoStep } from './guided-demo-play'
import type { DemoDevice, DemoTarget } from './guided-demo'
import type { DemoPlay } from './guided-demo-play'
import {
  DEMO_BUDGET_LEFT_CENTS,
  DEMO_BUDGETS,
  DEMO_CATEGORIES,
  DEMO_ENVELOPE,
  DEMO_LAST_MONTH,
  DEMO_MONTH_END,
  DEMO_PAST_MONTH,
  DEMO_RESTAURANTS,
  DEMO_SHARED,
  DEMO_SORTED,
  DEMO_SPENDING,
  DEMO_SPENT_CENTS,
  DEMO_STATEMENT,
  DEMO_WORTH,
  DEMO_WORTH_PARTS,
} from './guided-demo-figures'
import { DEMO_CHATS } from './guided-demo-words'

const DEVICES: DemoDevice[] = ['phone', 'computer']
const ALL = DEVICES.flatMap((device) =>
  DEMO_STEPS.map((step, at) => ({ device, at, title: step.title })),
)
const sum = (rows: readonly { cents: number }[]) =>
  rows.reduce((total, { cents }) => total + cents, 0)

/** Where each thing the finger goes to is drawn. */
const IN_PANEL: Partial<Record<DemoTarget, readonly string[]>> = {
  pick: ['category'],
  save: ['share'],
  'for-someone': ['share'],
  friend: ['share'],
}
const ON_PAGE: Partial<Record<DemoTarget, string>> = {
  add: 'statements',
  drop: 'statements',
  ask: 'home',
  bakery: 'operations',
  pizzeria: 'operations',
}

/** Whether `to` is on the screen of `play`, and nothing covers it. */
function reachable(
  to: DemoTarget,
  { scene }: DemoPlay,
  device: DemoDevice,
): boolean {
  const panels = IN_PANEL[to]
  if (panels) return scene.open && panels.includes(scene.panel ?? '')
  if (to === 'send')
    return scene.page === 'assistant' || (scene.open && scene.panel === 'ask')
  if (to === 'file')
    return device === 'computer'
      ? scene.page === 'statements' && scene.file === 'waiting'
      : scene.open && scene.panel === 'files'
  if (scene.open) return false
  if (to.startsWith('month-')) return scene.page === 'worth'
  // A phone's tab bar has three of them; the others are in the menu.
  if (to.startsWith('nav-'))
    return (
      scene.page !== 'assistant' &&
      (device === 'computer' ||
        ['nav-home', 'nav-operations', 'nav-menu'].includes(to) ||
        scene.page === 'menu')
    )
  return ON_PAGE[to] === scene.page
}

describe('the steps', () => {
  it.each(ALL)(
    '« $title » on a $device only touches what is shown',
    ({ at, device }) => {
      let play = demoOpens(at, device)
      for (const beat of DEMO_STEPS[at].beats(device)) {
        if (beat.to)
          expect([beat.to, reachable(beat.to, play, device)]).toEqual([
            beat.to,
            true,
          ])
        play = demoAfter(play, beat)
      }
      expect(play.down).toBe(false)
    },
  )

  it.each(ALL)('« $title » on a $device is short', ({ at, device }) => {
    expect(demoLasts(at, device)).toBeGreaterThan(3500)
    expect(demoLasts(at, device)).toBeLessThan(16000)
  })

  it.each(ALL)(
    '« $title » on a $device leaves its end to be looked at',
    ({ at, device }) => {
      const { ms, set } = demoBeats(at, device).at(-1)!
      expect(ms).toBeGreaterThanOrEqual(1200)
      expect(set).toEqual({ handless: true })
    },
  )

  it('says each step in few words', () => {
    for (const { title, line } of DEMO_STEPS) {
      expect(title.length).toBeLessThanOrEqual(24)
      for (const device of DEVICES)
        expect(line(device).length).toBeLessThanOrEqual(54)
    }
  })

  it('ends where the words say it does', () => {
    const last = (at: number) =>
      DEMO_STEPS[at].beats('phone').reduce(demoAfter, demoOpens(at, 'phone'))
        .scene
    expect(last(0)).toMatchObject({
      page: 'home',
      read: DEMO_STATEMENT.read,
      sorted: DEMO_SORTED.length,
      filled: true,
    })
    expect(last(1)).toMatchObject({ said: DEMO_CHATS.capi.length, open: true })
    expect(last(2)).toMatchObject({ page: 'budget', made: true })
    expect(last(3)).toMatchObject({
      page: 'envelopes',
      months: DEMO_ENVELOPE.months.length,
    })
    expect(last(4)).toMatchObject({ fixed: 3, kept: true })
    expect(last(5)).toMatchObject({
      page: 'owed',
      owedCents: DEMO_SHARED.partCents,
    })
    expect(last(6)).toMatchObject({ page: 'worth', month: DEMO_LAST_MONTH })
  })

  it('never types over an answer still to come', () => {
    for (const device of DEVICES)
      for (const at of [1, 2, 3]) {
        let play = demoOpens(at, device)
        for (const beat of DEMO_STEPS[at].beats(device)) {
          if (beat.set?.typed) expect(play.scene.thinking).toBe(false)
          play = demoAfter(play, beat)
        }
      }
  })
})

describe('the figures', () => {
  it('add up', () => {
    expect(sum(DEMO_SPENDING)).toBe(DEMO_SPENT_CENTS)
    expect(sum(DEMO_MONTH_END.rows)).toBe(DEMO_MONTH_END.cents)
    expect(sum(DEMO_RESTAURANTS.months)).toBe(DEMO_RESTAURANTS.cents)
    expect(DEMO_SHARED.partCents * 2).toBe(DEMO_SHARED.cents)
    expect(DEMO_ENVELOPE.monthCents * DEMO_ENVELOPE.months.length).toBe(
      DEMO_ENVELOPE.targetCents,
    )
    expect(sum(DEMO_ENVELOPE.lines)).toBe(DEMO_ENVELOPE.targetCents)
    const left = DEMO_BUDGETS.map(({ spentCents, limitCents }) => ({
      cents: limitCents - spentCents,
    }))
    expect(sum(left)).toBe(DEMO_BUDGET_LEFT_CENTS)
  })

  it('make the worth of each month out of its parts', () => {
    for (const { cents, partsCents } of DEMO_WORTH) {
      expect(partsCents).toHaveLength(DEMO_WORTH_PARTS.length)
      expect(partsCents.reduce((total, part) => total + part)).toBe(cents)
    }
    // Back along the curve, every part changes with the whole.
    const [then, now] = [DEMO_WORTH[DEMO_PAST_MONTH], DEMO_WORTH.at(-1)!]
    for (const [part, cents] of then.partsCents.entries())
      expect(cents).not.toBe(now.partsCents[part])
  })

  it('are the same from a page to another', () => {
    for (const { category, spentCents } of DEMO_BUDGETS)
      expect(DEMO_SPENDING).toContainEqual({ category, cents: spentCents })
  })

  it('have icons the apps can draw', () => {
    const icons = [
      ...Object.values(DEMO_CATEGORIES),
      ...DEMO_MONTH_END.rows,
      DEMO_ENVELOPE,
      ...DEMO_ENVELOPE.lines,
    ]
    for (const { icon } of icons)
      expect(CATEGORY_ICON_LABELS).toHaveProperty(icon)
  })

  it('keep the curve in its room', () => {
    for (const { x, y } of DEMO_WORTH)
      for (const share of [x, y]) {
        expect(share).toBeGreaterThanOrEqual(0)
        expect(share).toBeLessThanOrEqual(1)
      }
  })
})

describe('playDemoStep', () => {
  it('plays every beat, then says it is over', () => {
    vi.useFakeTimers()
    const play = vi.fn()
    const over = vi.fn()
    playDemoStep({ step: 1, device: 'phone' }, { play, over })
    vi.advanceTimersByTime(demoLasts(1, 'phone') - 1)
    expect(play).toHaveBeenCalledTimes(demoBeats(1, 'phone').length)
    expect(over).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(over).toHaveBeenCalledOnce()
    vi.useRealTimers()
  })

  it('stops at once', () => {
    vi.useFakeTimers()
    const play = vi.fn()
    const over = vi.fn()
    const stop = playDemoStep({ step: 0, device: 'computer' }, { play, over })
    stop()
    vi.runAllTimers()
    expect(play).toHaveBeenCalledOnce()
    expect(over).not.toHaveBeenCalled()
    vi.useRealTimers()
  })
})

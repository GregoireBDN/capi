import { describe, expect, it } from 'vitest'
import {
  CAPTURE_GUIDES,
  numberedScreen,
  captureGuide,
  firstWayToDo,
  stepHeard,
  waysCount,
  wayWorks,
} from './capture-setup'

describe('CAPTURE_GUIDES', () => {
  it('holds the three ways, each starting with its shortcut', () => {
    expect(CAPTURE_GUIDES.map((guide) => guide.key)).toEqual([
      'apple_pay',
      'siri',
      'image',
    ])
    expect(CAPTURE_GUIDES.map((guide) => guide.steps.length)).toEqual([4, 2, 2])
    expect(CAPTURE_GUIDES.map((guide) => guide.steps[0].installs)).toEqual([
      'capi',
      'capi',
      'image',
    ])
  })

  it('names each step and each gesture once in its guide', () => {
    for (const { steps } of CAPTURE_GUIDES) {
      const says = steps.map((step) => step.say)
      expect(new Set(says).size).toBe(says.length)
      for (const { does } of steps) {
        const taps = does.map((gesture) => gesture.tap)
        expect(new Set(taps).size).toBe(taps.length)
      }
    }
  })

  it('asks for the payment as three lines in the Apple Pay automation', () => {
    const asked = captureGuide('apple_pay')?.steps.flatMap(
      (step) => step.describe ?? [],
    )
    expect(asked).toHaveLength(1)
    expect(asked?.[0]).toMatch(/trois lignes.*montant.*marchand.*carte/)
  })

  it('never says « clé » nor « adresse »', () => {
    expect(JSON.stringify(CAPTURE_GUIDES)).not.toMatch(/clé|adresse/i)
  })
})

describe('captureGuide', () => {
  it('finds a guide by its key, and nothing for another word', () => {
    expect(captureGuide('siri')?.title).toBe('En le disant')
    expect(captureGuide('android')).toBeUndefined()
    expect(captureGuide(undefined)).toBeUndefined()
  })
})

describe('the ways that work', () => {
  const [pay, siri, image] = CAPTURE_GUIDES

  it('ticks a way once Capi received a payment by it', () => {
    expect(wayWorks(pay, [])).toBe(false)
    expect(wayWorks(pay, ['apple_pay'])).toBe(true)
    expect(wayWorks(siri, ['apple_pay'])).toBe(false)
    // A screenshot or a receipt photo: the same shortcut.
    expect(wayWorks(image, ['photo'])).toBe(true)
    expect(wayWorks(image, ['screenshot'])).toBe(true)
  })

  it('counts them for the big figure', () => {
    expect(waysCount([])).toEqual({ done: 0, of: 3 })
    expect(waysCount(['screenshot', 'photo', 'dictation'])).toEqual({
      done: 2,
      of: 3,
    })
  })

  it('shows first the first way left to do', () => {
    expect(firstWayToDo([]).key).toBe('apple_pay')
    expect(firstWayToDo(['apple_pay']).key).toBe('siri')
    expect(firstWayToDo(['apple_pay', 'dictation', 'photo']).key).toBe(
      'apple_pay',
    )
  })
})

describe('stepHeard', () => {
  it('reads a step with its place, its gestures and its sentence', () => {
    const steps = captureGuide('apple_pay')!.steps
    expect(stepHeard(steps[3], 3, 4)).toBe(
      `Étape 4 sur 4\u00a0: Décris-le, ${steps[3].describe}`,
    )
    // The sentence names the three things the server reads, and the shortcut.
    expect(steps[3].describe).toMatch(/Capi.*montant.*marchand.*carte/)
  })

  it('draws a screen with words of its step only, what to tap numbered (#1806)', () => {
    for (const guide of CAPTURE_GUIDES) {
      for (const step of guide.steps) {
        if (!step.screen) continue
        const { groups, actionHit, footHit } = numberedScreen(step.screen)
        const hits = [
          ...groups.flatMap((group) => group.rows.map((row) => row.hit)),
          actionHit,
          footHit,
        ].filter((hit) => hit > 0)
        expect(hits).toEqual(hits.map((_, i) => i + 1))
        // The sentence written in its field is ringed with no number.
        const typed = groups.some((group) => group.rows.some((r) => r.typed))
        expect(hits.length > 0 || typed).toBe(true)
        expect(typed).toBe(step.describe !== undefined)
        // Never an amount in a drawing.
        expect(JSON.stringify(step.screen)).not.toMatch(/\d/)
      }
    }
    // A step done in Capi or by voice has nothing of the iPhone to draw.
    expect(CAPTURE_GUIDES[0].steps[0].screen).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import {
  CAPTURE_GUIDES,
  captureGuide,
  hasCaptureKey,
  shortcutSubtitle,
} from './capture-setup'

describe('CAPTURE_GUIDES', () => {
  it('holds the three things to set up, each with its steps', () => {
    expect(CAPTURE_GUIDES.map((guide) => guide.key)).toEqual([
      'apple_pay',
      'siri',
      'image',
    ])
    expect(CAPTURE_GUIDES.map((guide) => guide.steps.length)).toEqual([4, 2, 4])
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

  it('types the payment as three lines in the Apple Pay automation', () => {
    const lines = captureGuide('apple_pay')?.steps.flatMap(
      (step) => step.lines ?? [],
    )
    expect(lines).toEqual(['Montant', 'Marchand', 'Carte ou pass'])
  })
})

describe('captureGuide', () => {
  it('finds a guide by its key, and nothing for another word', () => {
    expect(captureGuide('siri')?.title).toBe('Siri et bouton Action')
    expect(captureGuide('android')).toBeUndefined()
    expect(captureGuide(undefined)).toBeUndefined()
  })
})

describe('hasCaptureKey', () => {
  it('counts the capture key only', () => {
    expect(hasCaptureKey([{ scope: 'read' }, { scope: 'write' }])).toBe(false)
    expect(hasCaptureKey([{ scope: 'read' }, { scope: 'capture' }])).toBe(true)
    expect(hasCaptureKey([])).toBe(false)
  })

  it('offers a new key once there is one', () => {
    expect(shortcutSubtitle(false)).toBe('Clé et adresse')
    expect(shortcutSubtitle(true)).toBe('Nouvelle clé et adresse')
  })
})

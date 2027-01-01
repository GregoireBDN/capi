import { describe, expect, it } from 'vitest'
import { deckCards } from './welcome-deck'
import { welcomePicture } from './welcome-pictures'

const faces = { text: 'Text', figure: 'Figure' }

describe('the pictures of « On garde quoi ? »', () => {
  it('draws a whole scene for every card', () => {
    for (const { id } of deckCards(undefined, () => false)) {
      const svg = welcomePicture(id, faces)
      expect(svg).toMatch(/^<svg .*<\/svg>$/su)
      expect(svg).not.toMatch(/undefined|NaN/u)
    }
  })

  it('sets its words in the faces given', () => {
    expect(welcomePicture('subscriptions', faces)).toContain(
      'font-family="Figure"',
    )
  })
})

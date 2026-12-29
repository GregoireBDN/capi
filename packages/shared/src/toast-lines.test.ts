import { describe, expect, it } from 'vitest'
import { toastFits, toastLines } from './toast-lines'

const SMALL = { screen: 320 }
const PHONE = { screen: 390 }
const COMPUTER = { screen: 1280 }

describe('toastLines', () => {
  it('stays on one line when the words fit', () => {
    expect(toastLines('Solde enregistré', SMALL)).toEqual({
      title: 'Solde enregistré',
    })
    const failure = 'Budget pas enregistré, réessayez'
    expect(toastLines(failure, PHONE)).toEqual({ title: failure })
  })

  it('puts what to do under what happened on a smaller screen', () => {
    expect(toastLines('Budget pas enregistré, réessayez', SMALL)).toEqual({
      title: 'Budget pas enregistré',
      detail: 'Réessayez',
    })
  })

  it('leaves less room beside an action, and in a larger text', () => {
    const text = 'Catégorie archivée · Cadeaux'
    expect(toastLines(text, PHONE)).toEqual({ title: text })
    const lines = { title: 'Catégorie archivée', detail: 'Cadeaux' }
    expect(toastLines(text, { screen: 375, action: 'Annuler' })).toEqual(lines)
    expect(toastLines(text, { ...SMALL, textScale: 1.25 })).toEqual(lines)
  })

  it('cuts at the first mark that lets both lines fit', () => {
    expect(
      toastLines('Virement oublié : vous devez 24,50 € à Sam', PHONE),
    ).toEqual({ title: 'Virement oublié', detail: 'Vous devez 24,50 € à Sam' })
    // A comma inside an amount is not one.
    expect(
      toastLines('Dette de 1 224,50 € enregistrée pour Sam', SMALL),
    ).toEqual({ title: 'Dette de 1 224,50 € enregistrée pour Sam' })
  })

  it('cuts before a long name when nothing else does', () => {
    expect(
      toastLines('Demande envoyée à Maximilienne-Alexandrine', SMALL),
    ).toEqual({
      title: 'Demande envoyée',
      detail: 'À Maximilienne-Alexandrine',
    })
  })

  it('keeps a long text on one line on a computer', () => {
    const text = 'Données verrouillées : allez dans Réglages › Sécurité'
    expect(toastLines(text, COMPUTER)).toEqual({ title: text })
  })
})

describe('toastFits', () => {
  it('refuses what holds neither on one line nor on two', () => {
    expect(toastFits('Plus de règlement d’avance prévu avec Sam', SMALL)).toBe(
      false,
    )
    expect(toastFits('Pas de connexion, réessayez', SMALL)).toBe(true)
  })
})

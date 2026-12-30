import { describe, expect, it } from 'vitest'
import { LEADS, Typed } from './typed'

const QUESTION = 'Combien j’ai dépensé avec ma Carte Resto le moi dernier ?'

describe('Typed', () => {
  it('finds the words as they were typed, small words included', () => {
    const typed = new Typed(QUESTION)
    expect(typed.find('carte resto', LEADS.account)).toBe('ma Carte Resto')
    expect(typed.find('mois dernier', LEADS.period)).toBe('le moi dernier')
    expect(typed.find('novembre', LEADS.period)).toBeNull()
    expect(typed.find('', LEADS.period)).toBeNull()
  })

  it('takes the end of « ce mois-ci » and the whole « au mois de »', () => {
    expect(
      new Typed('mes courses ce mois-ci').find('ce mois', LEADS.period),
    ).toBe('ce mois-ci')
    expect(
      new Typed('au mois de novembre').find('novembre', LEADS.period),
    ).toBe('au mois de novembre')
  })

  it('finds a name said in part, its words side by side', () => {
    const typed = new Typed('le repas avec Léa à Lyon, puis Léa')
    expect(typed.naming(['Léa Test'], LEADS.other)).toBe('avec Léa')
    expect(typed.naming(['Hugo'], LEADS.other)).toBeNull()
    expect(typed.naming([], LEADS.other)).toBeNull()
  })
})

import { describe, expect, it } from 'vitest'
import { takeBroad } from './broad'

const all = (question: string) => ({ question, broad: true })

describe('takeBroad', () => {
  it.each([
    ['donne moi des info sur mes voiture', 'mes voiture'],
    ['Tu peux me donner des infos sur Lidl ?', 'Lidl ?'],
    ['des informations à propos de l’assurance', 'l’assurance'],
    ['parle-moi de novembre', 'novembre'],
    ['Dis-moi tout sur mes courses', 'mes courses'],
    ['que sais-tu de mes abonnements', 'mes abonnements'],
    ['fais le point sur mon budget', 'mon budget'],
    ['comment va mon épargne', 'mon épargne'],
    ['donne-moi des infos', ''],
    ['fais le point', ''],
  ])('« %s » is all there is on « %s »', (question, thing) => {
    expect(takeBroad(question)).toEqual(all(thing))
  })

  it.each([
    'combien j’ai sur mon compte',
    'plus de 100 € chez Lidl',
    'comment va évoluer mon solde',
    'comment vais-je finir le mois',
    'tout sauf le loyer',
    'dis-moi combien j’ai dépensé',
  ])('« %s » asks for one thing', (question) => {
    expect(takeBroad(question)).toEqual({ question, broad: false })
  })
})

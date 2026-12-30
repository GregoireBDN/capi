import type { UseCase } from './types'

const NOW = '2026-12'

/**
 * « Des infos sur mes voitures » was answered « Rien en décembre pour
 * Transport » (#1809): the cars of « Voitures » have an answer of their own.
 */
export const carCases: readonly UseCase[] = [
  ['donne moi des info sur mes voiture', 'cars'],
  ['des infos sur mes voitures', 'cars'],
  ['mes voitures', 'cars'],
  ['ma voiture', 'cars'],
  ['parle-moi de ma voiture', 'cars'],
  ['fais le point sur mes voitures', 'cars'],
  ['comment vont mes voitures', 'cars'],
  ['montre-moi mes voitures', 'cars'],
  ['combien me coûte ma voiture', 'cars'],
  ['combien me coûte la voiture', 'cars'],
  ['combien coûte la voiture en novembre', 'cars', { on: '2026-11' }],
  ['combien m’a coûté ma voiture cette année', 'cars', { on: '2026' }],
  ['quelle voiture coûte le plus cher', 'cars', { measure: 'largest' }],
  ['laquelle de mes voitures me coûte le plus', 'cars', { measure: 'largest' }],
  ['des infos sur la Scénic', 'cars', { car: 'Scénic' }],
  ['ma scenic', 'cars', { car: 'Scénic' }],
  ['parle-moi de la Clio', 'cars', { car: 'Clio de Léa' }],
  [
    'combien coûte la Scénic en novembre',
    'cars',
    { car: 'Scénic', on: '2026-11' },
  ],
  ['le compteur de ma voiture', 'cars', { measure: 'odometer' }],
  ['quel est le kilométrage de ma voiture', 'cars', { measure: 'odometer' }],
  [
    'combien de km au compteur de la Scénic',
    'cars',
    { car: 'Scénic', measure: 'odometer' },
  ],
  ['combien de km au compteur ?', 'cars', { measure: 'odometer' }],
  ['combien consomme ma voiture', 'cars', { measure: 'cost' }],
  ['la Scénic consomme combien', 'cars', { car: 'Scénic', measure: 'cost' }],
  ['la voiture de Léa', 'cars', { who: 'Léa' }],
  // Over months, it is the fuel that Opérations counts.
  [
    'combien coûte ma voiture par mois',
    'spending',
    { cat: 'fuel', per: 'month' },
  ],
  [
    'combien j’ai payé d’assurance pour ma voiture',
    'spending',
    { cat: 'insurance' },
  ],
  // Its own subjects still go first.
  ['combien de km ce mois', 'trips', { on: NOW }],
  ['la carte grise de ma voiture', 'documents'],
  ['combien pour le garage de ma voiture', 'spending', { shop: 'garage' }],
]

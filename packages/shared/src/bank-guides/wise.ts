import type { BankGuide, GuidePath, GuidePlace } from './types'

/**
 * The bank's own page gives one path for its site and its app: the same
 * words, drawn as a page or as a phone.
 */
const path = (place: GuidePlace): GuidePath => {
  const site = place === 'site'
  const nav = site ? ['Accueil', 'Transactions'] : []
  return {
    place,
    steps: [
      {
        say: 'En haut de l’accueil, touche tes',
        quote: 'initiales',
        nav,
        body: [
          { kind: 'button', label: 'AB', filled: true },
          { kind: 'row', label: 'EUR' },
          { kind: 'row' },
        ],
        ring: { at: 'body', index: 0 },
      },
      {
        say: 'Puis',
        quote: 'Relevés et rapports',
        nav,
        body: [
          { kind: 'line', width: 'medium' },
          { kind: 'row', label: 'Relevés et rapports' },
          { kind: 'row' },
        ],
        ring: { at: 'body', index: 1 },
      },
      {
        say: 'Ensuite',
        quote: 'Relevés',
        nav,
        title: 'Relevés et rapports',
        body: [
          { kind: 'row', label: 'Relevés' },
          { kind: 'row' },
          { kind: 'line', width: 'medium' },
        ],
        ring: { at: 'body', index: 0 },
      },
      {
        say: 'Puis',
        quote: 'Créer un relevé',
        nav,
        title: 'Relevés',
        body: [
          { kind: 'row', label: 'Créer un relevé' },
          { kind: 'row' },
          { kind: 'row' },
        ],
        ring: { at: 'body', index: 0 },
      },
      {
        say: 'Tes euros, tes dates, puis le format',
        quote: 'CSV',
        hint: 'Il arrive dans «\u00a0Personnalisé\u00a0».',
        nav,
        title: 'Créer un relevé',
        body: [
          { kind: 'row', label: 'EUR' },
          { kind: 'dates' },
          { kind: 'chips', items: ['CSV', 'PDF', 'XLSX'] },
        ],
        ring: { at: 'body', index: 2, item: 0 },
      },
    ],
    source: {
      url: 'https://wise.com/fr/help/articles/2736049/comment-telecharger-un-releve',
      site: 'wise.com',
      readOn: '2026-12-29',
    },
    checkedOn: null,
  }
}

export const WISE: BankGuide = {
  id: 'wise',
  name: 'Wise',
  initials: 'W',
  color: '#9fe870',
  accent: '#163300',
  menu: 'bar',
  aliases: ['wise', 'transferwise'],
  site: { url: 'https://wise.com/', name: 'wise.com' },
  appStore: 'https://apps.apple.com/fr/app/id612261027',
  paths: [path('site'), path('app')],
}

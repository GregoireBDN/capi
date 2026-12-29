import type { BankGuide, GuidePath } from './types'

const NAV = ['Comptes'] as const

/**
 * Caisse d'Épargne and Banque Populaire: one group, one site, the same help
 * page word for word. One set of steps, two colours.
 */
const sitePath = (url: string, site: string): GuidePath => ({
  place: 'site',
  steps: [
    {
      say: 'Sur la ligne de ton compte,',
      quote: 'Gérer',
      hint: 'Absent\u00a0? Ton nom, Autres réglages, Fonctionnalités avancées.',
      nav: NAV,
      body: [
        { kind: 'row', label: 'Compte courant' },
        { kind: 'button', label: 'Gérer' },
        { kind: 'row' },
      ],
      ring: { at: 'body', index: 1 },
    },
    {
      say: 'Puis',
      quote: 'Télécharger les opérations',
      nav: NAV,
      body: [
        { kind: 'row', label: 'Compte courant' },
        { kind: 'menu', items: ['Télécharger les opérations'] },
        { kind: 'line', width: 'medium' },
      ],
      ring: { at: 'body', index: 1, item: 0 },
    },
    {
      say: 'Choisis le format',
      quote: 'Excel (.csv)',
      nav: NAV,
      body: [
        {
          kind: 'choices',
          as: 'radio',
          items: [
            'Excel (.csv)',
            'PDF (.pdf)',
            'Quicken (.qif)',
            'Money (.ofx)',
          ],
          chosen: 0,
        },
      ],
      ring: { at: 'body', index: 0, item: 0 },
    },
    {
      say: 'Tes dates, le séparateur « ; », puis',
      quote: 'Télécharger',
      nav: NAV,
      body: [
        { kind: 'dates' },
        { kind: 'chips', items: [';', ','] },
        { kind: 'button', label: 'Télécharger', filled: true },
      ],
      ring: { at: 'body', index: 2 },
    },
  ],
  // The bank's own page; it does not name the last button, which comes from
  // orthophinance.com (read the same day).
  source: { url, site, readOn: '2026-12-29' },
  checkedOn: null,
})

export const CAISSE_EPARGNE: BankGuide = {
  id: 'caisse-epargne',
  name: 'Caisse d’Épargne',
  initials: 'CE',
  color: '#d90023',
  accent: '#d90023',
  menu: 'bar',
  aliases: ['caisse d epargne', 'caisse epargne'],
  site: { url: 'https://www.caisse-epargne.fr/', name: 'caisse-epargne.fr' },
  paths: [
    sitePath(
      'https://www.caisse-epargne.fr/faq-particuliers/comptes-et-documents/operations/comment-exporter-mes-operations/',
      'caisse-epargne.fr',
    ),
  ],
}

export const BANQUE_POPULAIRE: BankGuide = {
  id: 'banque-populaire',
  name: 'Banque Populaire',
  initials: 'BP',
  color: '#192d6d',
  accent: '#2c619c',
  menu: 'bar',
  aliases: ['banque populaire'],
  site: { url: 'https://www.banquepopulaire.fr/', name: 'banquepopulaire.fr' },
  paths: [
    sitePath(
      'https://www.banquepopulaire.fr/faq-particuliers/comptes-et-documents/operations/comment-exporter-mes-operations/',
      'banquepopulaire.fr',
    ),
  ],
}

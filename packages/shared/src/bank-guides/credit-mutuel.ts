import type { BankGuide } from './types'

/** The CIC's sister bank, on the same software: assumed to be its menu. */
const NAV = ['Situation', 'Opérations', 'Services'] as const

export const CREDIT_MUTUEL: BankGuide = {
  id: 'credit-mutuel',
  name: 'Crédit Mutuel',
  initials: 'CM',
  color: '#dc0127',
  accent: '#1f3d8f',
  band: '#1f3d8f',
  menu: 'light',
  aliases: ['credit mutuel'],
  site: { url: 'https://www.creditmutuel.fr/', name: 'creditmutuel.fr' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans le menu,',
          quote: 'Situation',
          nav: NAV,
          body: [
            { kind: 'row', label: 'Compte courant' },
            { kind: 'row', label: 'Livret' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'nav', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Téléchargement',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'menu', items: ['Téléchargement'] },
            { kind: 'line', width: 'short' },
          ],
          ring: { at: 'body', index: 1, item: 0 },
        },
        {
          say: 'Choisis le format',
          quote: 'CSV',
          nav: NAV,
          open: 0,
          title: 'Dernières opérations',
          body: [
            {
              kind: 'choices',
              as: 'radio',
              items: ['OFX', 'QIF', 'Excel', 'CSV'],
              chosen: 3,
            },
          ],
          ring: { at: 'body', index: 0, item: 3 },
        },
        {
          say: 'Coche un seul compte, tes dates, puis',
          quote: 'Télécharger',
          hint: 'Deux mois en arrière, pas plus.',
          nav: NAV,
          open: 0,
          title: 'Dernières opérations',
          body: [
            {
              kind: 'choices',
              as: 'check',
              items: ['Compte courant', 'Livret'],
              chosen: 0,
            },
            { kind: 'dates' },
            { kind: 'button', label: 'Télécharger', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // Not the bank's own page. Crédit Mutuel de Bretagne and du Sud-Ouest
      // have another site, with « Télécharger les opérations » instead.
      source: {
        url: 'https://orthophinance.com/docs/manuel/a-saisir-chaque-mois/export-banque/credit-mutuel/',
        site: 'orthophinance.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

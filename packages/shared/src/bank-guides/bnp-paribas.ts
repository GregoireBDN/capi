import type { BankGuide } from './types'

const NAV = ['Comptes et Contrats', 'Virements et services'] as const

export const BNP_PARIBAS: BankGuide = {
  id: 'bnp-paribas',
  name: 'BNP Paribas',
  initials: 'BN',
  color: '#00703b',
  accent: '#00703b',
  menu: 'bar',
  aliases: ['bnp paribas', 'bnp'],
  site: { url: 'https://mabanque.bnpparibas/', name: 'mabanque.bnpparibas' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans le menu,',
          quote: 'Comptes et Contrats',
          nav: NAV,
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'nav', index: 0 },
        },
        {
          say: 'Touche la flèche à gauche de ton',
          quote: 'compte',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'row', label: '›  Compte de chèques' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Télécharger mes opérations',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'row', label: 'Compte de chèques' },
            { kind: 'line', width: 'long' },
            { kind: 'button', label: 'Télécharger mes opérations' },
          ],
          ring: { at: 'body', index: 2 },
        },
        {
          say: 'Choisis le format',
          quote: 'Excel (.csv)',
          nav: NAV,
          open: 0,
          title: 'Mes relevés d’opérations',
          body: [
            {
              kind: 'choices',
              as: 'radio',
              items: ['Excel (.csv)', 'OFX', 'QIF'],
              chosen: 0,
            },
          ],
          ring: { at: 'body', index: 0, item: 0 },
        },
        {
          say: 'Tes dates, puis',
          quote: 'Suivant',
          hint: 'Télécharge-le à la page d’après.',
          nav: NAV,
          open: 0,
          title: 'Mes relevés d’opérations',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'dates' },
            { kind: 'button', label: 'Suivant', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // The bank's own page stops at « Télécharger mes opérations » and names
      // no format: the last two steps come from scancompte.com and, for its
      // professional site, orthophinance.com (read the same day).
      source: {
        url: 'https://mabanque.bnpparibas/fr/notre-offre/comptes-cartes-et-services/gerer-ses-comptes-et-son-budget/gerer-ses-comptes-en-ligne/tutoriels-videos/telecharger-vos-releves-d-operation',
        site: 'mabanque.bnpparibas',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

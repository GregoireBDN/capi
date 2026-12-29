import type { BankGuide } from './types'

const NAV = ['Accueil', 'Paramètres'] as const

export const N26: BankGuide = {
  id: 'n26',
  name: 'N26',
  initials: 'N',
  color: '#1d1d1b',
  accent: '#36a18b',
  menu: 'bar',
  aliases: ['n26'],
  site: { url: 'https://app.n26.com/', name: 'n26.com' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Sur l’accueil, ouvre ton',
          quote: 'compte',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'row', label: 'Compte principal' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Téléchargements',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: 'Téléchargements' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Sous Activité du compte : tes dates, CSV, puis',
          quote: 'Télécharger',
          nav: NAV,
          open: 0,
          title: 'Activité du compte',
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['CSV', 'PDF'] },
            { kind: 'button', label: 'Télécharger', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // The bank's own page. Its app gives a PDF only, which Capi cannot read.
      source: {
        url: 'https://support.n26.com/fr-fr/paiements-virements-et-retraits/solde-et-plafonds/comment-obtenir-un-releve-bancaire',
        site: 'support.n26.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

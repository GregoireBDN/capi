import type { BankGuide } from './types'

/** « Documents » first: on a narrow phone the last word is left out. */
const NAV = ['Documents', 'Comptes & Cartes'] as const

export const CREDIT_AGRICOLE: BankGuide = {
  id: 'credit-agricole',
  name: 'Crédit Agricole',
  initials: 'CA',
  color: '#006645',
  accent: '#d6101c',
  menu: 'bar',
  aliases: ['credit agricole'],
  site: { url: 'https://www.credit-agricole.fr/', name: 'credit-agricole.fr' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans le menu,',
          quote: 'Documents',
          nav: NAV,
          body: [
            { kind: 'row', label: 'Compte de dépôt' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'nav', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Télécharger l’historique des opérations',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'line', width: 'medium' },
            {
              kind: 'button',
              label: 'Télécharger l’historique des opérations',
            },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Ton compte, puis le format',
          quote: 'CSV',
          hint: 'Excel est coché d’office, Capi ne le lit pas.',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'row', label: 'Compte de dépôt' },
            {
              kind: 'choices',
              as: 'radio',
              items: ['XLSX (Excel)', 'CSV', 'OFX'],
              chosen: 1,
            },
          ],
          ring: { at: 'body', index: 1, item: 1 },
        },
        {
          say: 'Plus bas, tes dates, puis',
          quote: 'Valider',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'dates' },
            { kind: 'button', label: 'Valider', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // Not the bank's own page. The menu's words change from one regional
      // bank to another.
      source: {
        url: 'https://orthophinance.com/docs/manuel/a-saisir-chaque-mois/export-banque/credit-agricole/',
        site: 'orthophinance.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

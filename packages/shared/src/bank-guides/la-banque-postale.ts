import type { BankGuide } from './types'

const NAV = ['Comptes & contrats', 'Documents & suivi'] as const

export const LA_BANQUE_POSTALE: BankGuide = {
  id: 'la-banque-postale',
  name: 'La Banque Postale',
  initials: 'BP',
  color: '#1e4898',
  accent: '#38a7e5',
  menu: 'bar',
  aliases: ['la banque postale', 'banque postale'],
  site: { url: 'https://www.labanquepostale.fr/', name: 'labanquepostale.fr' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans Comptes bancaires, ouvre ton',
          quote: 'compte',
          nav: NAV,
          title: 'Comptes bancaires',
          body: [
            { kind: 'row', label: 'Compte courant' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Au-dessus des opérations,',
          quote: 'Télécharger le détail',
          nav: NAV,
          title: 'Compte courant',
          body: [
            { kind: 'button', label: 'Télécharger le détail' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Confirmer',
          nav: NAV,
          body: [
            { kind: 'line', width: 'long' },
            { kind: 'line', width: 'medium' },
            { kind: 'button', label: 'Confirmer', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
        {
          say: 'Choisis ce format, puis valide :',
          quote: 'tableur CSV',
          nav: NAV,
          body: [
            { kind: 'row', label: 'Compte courant' },
            {
              kind: 'choices',
              as: 'radio',
              items: ['tableur CSV', 'tableur TSV', 'format OFX'],
              chosen: 0,
            },
          ],
          ring: { at: 'body', index: 1, item: 0 },
        },
      ],
      // The bank's own page; where the button sits and « Comptes bancaires »
      // come from scancompte.com and orthophinance.com (2026-12-29).
      source: {
        url: 'https://www.labanquepostale.fr/particulier/faq-centre-aide/comptes-et-cartes/comptes-bancaires/format-telechargement-detail-operations.html',
        site: 'labanquepostale.fr',
        readOn: '2026-12-28',
      },
      checkedOn: null,
    },
  ],
}

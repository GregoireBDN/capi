import type { BankGuide } from './types'

const NAV = ['Comptes', 'Documents'] as const

export const LCL: BankGuide = {
  id: 'lcl',
  name: 'LCL',
  initials: 'L',
  color: '#1f368b',
  accent: '#fdd501',
  menu: 'bar',
  aliases: ['lcl', 'credit lyonnais', 'le credit lyonnais'],
  site: { url: 'https://monespace.lcl.fr/', name: 'lcl.fr' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans Synthèse des comptes, ouvre ton',
          quote: 'compte',
          nav: NAV,
          title: 'Synthèse des comptes',
          body: [
            { kind: 'row', label: 'Compte de dépôts' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Sous le solde,',
          quote: 'Exporter les opérations',
          nav: NAV,
          title: 'Compte de dépôts',
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: 'Exporter les opérations' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Tes dates, le format CSV, puis',
          quote: 'Télécharger',
          hint: 'Si demandé\u00a0: «\u00a0Écritures du compte\u00a0».',
          nav: NAV,
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['CSV', 'OFX', 'QIF', 'CFONB'] },
            { kind: 'button', label: 'Télécharger', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // Not the bank's own page, whose help still describes its former site.
      source: {
        url: 'https://orthophinance.com/docs/manuel/a-saisir-chaque-mois/export-banque/lcl/',
        site: 'orthophinance.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

import type { BankGuide } from './types'

export const TRADE_REPUBLIC: BankGuide = {
  id: 'trade-republic',
  name: 'Trade Republic',
  initials: 'TR',
  color: '#1d1d1b',
  accent: '#1d1d1b',
  menu: 'bar',
  aliases: ['trade republic'],
  site: { url: 'https://traderepublic.com/', name: 'traderepublic.com' },
  appStore: 'https://apps.apple.com/fr/app/id1410703839',
  paths: [
    {
      place: 'app',
      steps: [
        {
          say: 'En haut à droite, ton',
          quote: 'profil',
          nav: [],
          title: 'Portefeuille',
          body: [
            { kind: 'button', label: 'Profil' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Relevés',
          nav: [],
          title: 'Profil',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Relevés' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Ensuite',
          quote: 'Exportation de transactions',
          nav: [],
          title: 'Relevés',
          body: [
            { kind: 'row' },
            { kind: 'menu', items: ['Exportation de transactions'] },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1, item: 0 },
        },
        {
          say: 'Tes dates, puis',
          quote: 'Créer',
          nav: [],
          title: 'Exportation',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'dates' },
            { kind: 'button', label: 'Créer', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // Not the bank's own page (its help names no export). The file mixes
      // the cash account and the securities.
      source: {
        url: 'https://baggr.fr/aide/importer-ses-transactions/cas-particulier-trade-republic',
        site: 'baggr.fr',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

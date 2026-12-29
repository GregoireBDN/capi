import type { BankGuide } from './types'

export const BOURSOBANK: BankGuide = {
  id: 'boursobank',
  name: 'BoursoBank',
  initials: 'B',
  color: '#0d1b3e',
  accent: '#c2266e',
  menu: 'bar',
  aliases: ['boursobank', 'boursorama', 'bourso'],
  site: { url: 'https://clients.boursobank.com/', name: 'boursobank.com' },
  appStore: 'https://apps.apple.com/fr/app/id425368900',
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Ouvre ton',
          quote: 'compte',
          nav: ['Mes comptes', 'Services', 'Produits'],
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Compte bancaire' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Sur la page du compte, sous les dates,',
          quote: 'Exporter les opérations',
          nav: ['Mes comptes', 'Services', 'Produits'],
          body: [
            { kind: 'dates' },
            {
              kind: 'button',
              label: 'Exporter les opérations',
              filled: true,
            },
            { kind: 'line', width: 'long' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Tes dates, le format CSV, puis',
          quote: 'Exporter',
          nav: ['Mes comptes', 'Services', 'Produits'],
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['CSV', 'Excel', 'QIF', 'OFX'] },
            { kind: 'button', label: 'Exporter', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // The bank's help page (« Rechercher », then « Exporter en Format
      // CSV ») no longer matches the site: the steps follow the owner's
      // own captures of it, 2026-12-28 (never kept in the repository).
      source: {
        url: 'https://www.boursobank.com/aide-en-ligne/banque/releves-et-documents-bancaires/question/comment-et-sous-quels-formats-puis-je-exporter-mes-mouvements-de-compte-et-de-carte-bancaire-26780',
        site: 'boursobank.com',
        readOn: '2026-12-28',
      },
      checkedOn: null,
    },
    {
      place: 'app',
      steps: [
        {
          say: 'Ouvre ton',
          quote: 'compte',
          nav: [],
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'row', label: 'Compte bancaire' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Touche la loupe',
          nav: [],
          body: [
            { kind: 'icon', icon: 'search' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Sous la recherche,',
          quote: 'Exporter les opérations',
          nav: [],
          body: [
            { kind: 'line', width: 'long' },
            {
              kind: 'button',
              label: 'Exporter les opérations',
              filled: true,
            },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Ta période, le format CSV, puis',
          quote: 'Exporter',
          nav: [],
          body: [
            { kind: 'row', label: 'Période' },
            { kind: 'chips', items: ['CSV', 'Excel', 'OFX'] },
            { kind: 'button', label: 'Exporter', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      // Told by the owner, then redrawn from his own captures of the
      // search and export screens (never kept in the repository). Where
      // the magnifier sits is not on them: the path waits for his check.
      source: { toldOn: '2026-12-28' },
      checkedOn: null,
    },
  ],
}

import type { BankGuide, GuideStep } from './types'

const NAV = ['Accueil'] as const

/** Both of its paths end on the same two screens. */
const lastSteps = (nav: readonly string[]): GuideStep[] => [
  {
    say: 'Choisis',
    quote: 'Excel',
    hint: 'Le fichier reçu est bien un CSV.',
    nav,
    title: 'Relevé',
    body: [
      { kind: 'chips', items: ['Excel', 'PDF'] },
      { kind: 'line', width: 'long' },
      { kind: 'line', width: 'medium' },
    ],
    ring: { at: 'body', index: 0, item: 0 },
  },
  {
    say: 'Tes dates, puis',
    quote: 'Générer',
    nav,
    title: 'Relevé',
    body: [
      { kind: 'chips', items: ['Excel', 'PDF'] },
      { kind: 'dates' },
      { kind: 'button', label: 'Générer', filled: true },
    ],
    ring: { at: 'body', index: 2 },
  },
]

export const REVOLUT: BankGuide = {
  id: 'revolut',
  name: 'Revolut',
  initials: 'R',
  color: '#191c1f',
  accent: '#191c1f',
  menu: 'bar',
  aliases: ['revolut'],
  site: { url: 'https://app.revolut.com/', name: 'revolut.com' },
  appStore: 'https://apps.apple.com/fr/app/id932493382',
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Sur l’accueil, au-dessus des opérations,',
          quote: 'Relevé',
          nav: NAV,
          open: 0,
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: 'Relevé' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        ...lastSteps(NAV),
      ],
      // The bank's own page tells the app's path only.
      source: {
        url: 'https://www.scancompte.com/banques/exporter-releve-revolut',
        site: 'scancompte.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
    {
      place: 'app',
      steps: [
        {
          say: 'Sous ton solde, Comptes, puis ton',
          quote: 'compte en euros',
          nav: [],
          title: 'Comptes',
          body: [
            { kind: 'row', label: 'EUR' },
            { kind: 'row' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Touche',
          quote: 'Plus',
          nav: [],
          title: 'EUR',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'button', label: '…  Plus' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Puis',
          quote: 'Relevé',
          nav: [],
          title: 'EUR',
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'row', label: 'Relevé' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        ...lastSteps([]),
      ],
      // The bank's own page, in French on its joint account's page. That its
      // « Excel » is a .csv comes from scancompte.com and Comptacrypto's help.
      source: {
        url: 'https://help.revolut.com/help/profile-and-plan/managing-my-account/account-statement-per-chosen-currency/',
        site: 'help.revolut.com',
        readOn: '2026-12-29',
      },
      checkedOn: null,
    },
  ],
}

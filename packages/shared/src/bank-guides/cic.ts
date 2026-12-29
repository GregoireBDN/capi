import type { BankGuide } from './types'

/** The first words of CIC's menu, as the owner's captures show them. */
const CIC_NAV = ['Raccourcis', 'Situation', 'Opérations', 'Services'] as const

export const CIC: BankGuide = {
  id: 'cic',
  name: 'CIC',
  initials: 'C',
  color: '#25368b',
  accent: '#007c82',
  band: '#005257',
  appColor: '#39818a',
  menu: 'light',
  aliases: ['cic'],
  site: { url: 'https://www.cic.fr/', name: 'cic.fr' },
  appStore: 'https://apps.apple.com/fr/app/id1436157872',
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans le menu,',
          quote: 'Situation',
          nav: CIC_NAV,
          body: [
            { kind: 'row', label: 'Compte courant' },
            { kind: 'row', label: 'Livret A' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'nav', index: 1 },
        },
        {
          say: 'Puis',
          quote: 'Téléchargement',
          nav: CIC_NAV,
          open: 1,
          body: [
            {
              kind: 'menu',
              items: [
                'Comptes et contrats',
                'Avis d’opérés',
                'Téléchargement',
                'Portefeuilles Titres',
              ],
            },
          ],
          ring: { at: 'body', index: 0, item: 2 },
        },
        {
          say: 'Choisis le format',
          quote: 'CSV',
          nav: CIC_NAV,
          open: 1,
          title: 'Téléchargement d’opérations',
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
          say: 'Plus bas, coche un seul compte, puis',
          quote: 'Télécharger',
          nav: CIC_NAV,
          open: 1,
          title: 'Téléchargement d’opérations',
          body: [
            {
              kind: 'choices',
              as: 'check',
              items: ['Compte courant', 'Livret A'],
              chosen: 0,
            },
            { kind: 'button', label: 'Télécharger', filled: true },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      // The menu, the formats and « one account only » follow the owner's
      // own captures of the site, 2026-12-29 (never kept in the
      // repository); the last button is not on them, it comes from this page.
      source: {
        url: 'https://pilotkine.fr/aide/exporter-son-releve-csv-par-banque',
        site: 'pilotkine.fr',
        readOn: '2026-12-28',
      },
      checkedOn: null,
    },
    {
      place: 'app',
      file: 'pdf',
      steps: [
        {
          say: 'En bas à droite,',
          quote: 'Plus',
          nav: [],
          title: 'Accueil',
          body: [
            { kind: 'row', label: 'Compte courant' },
            { kind: 'line', width: 'long' },
            {
              kind: 'tabs',
              items: ['Accueil', 'Comptes', 'Virements', 'Plus'],
            },
          ],
          ring: { at: 'body', index: 2, item: 3 },
        },
        {
          say: 'Puis',
          quote: 'RIB/IBAN et documents',
          nav: [],
          title: 'Plus de fonctionnalités',
          body: [
            {
              kind: 'menu',
              items: ['Moyens de paiement', 'RIB/IBAN et documents', 'Bourse'],
            },
          ],
          ring: { at: 'body', index: 0, item: 1 },
        },
        {
          say: 'Ensuite',
          quote: 'Extraits de comptes et documents',
          nav: [],
          title: 'RIB/IBAN et documents',
          body: [
            {
              kind: 'menu',
              items: [
                'RIB/IBAN',
                'Extraits de comptes et documents',
                'Attestations assurances',
              ],
            },
          ],
          ring: { at: 'body', index: 0, item: 1 },
        },
        {
          say: 'Onglet Extraits, ouvre le mois voulu :',
          quote: 'Extrait de comptes',
          nav: [],
          title: 'Documents',
          body: [
            { kind: 'chips', items: ['Extraits', 'Contrats'] },
            { kind: 'row', label: 'Extrait de comptes' },
            { kind: 'row', label: 'Extrait de comptes' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'En haut à droite, l’icône de partage, puis',
          quote: 'Enregistrer dans Fichiers',
          nav: [],
          title: 'Retour',
          body: [
            { kind: 'icon', icon: 'share' },
            { kind: 'line', width: 'medium' },
            { kind: 'line', width: 'long' },
            { kind: 'line', width: 'long' },
            { kind: 'line', width: 'medium' },
            { kind: 'line', width: 'long' },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 0 },
        },
      ],
      // The app gives no CSV, only the monthly statement, which Capi reads
      // (#790). Drawn after the owner's captures (never kept in the
      // repository), « Enregistrer dans Fichiers » being the iPhone's words.
      source: { toldOn: '2026-12-29' },
      checkedOn: null,
    },
  ],
}

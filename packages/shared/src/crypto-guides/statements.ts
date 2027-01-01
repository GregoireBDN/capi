import type { BankGuide } from '../bank-guides/types'

/*
 * Where each platform hands over the file Capi reads (#1954): the same few
 * drawn screens as a bank's (`bank-guides/`), from each platform's own help
 * page read on 2027-01-01, never followed yet by someone with an account
 * there. The words are quoted as the page writes them, in French when it is
 * in French.
 */

const READ_ON = '2027-01-01'

export const BINANCE: BankGuide = {
  id: 'binance',
  name: 'Binance',
  initials: 'B',
  color: '#1e2329',
  accent: '#f0b90b',
  menu: 'bar',
  aliases: ['binance'],
  site: { url: 'https://www.binance.com/', name: 'binance.com' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'En haut à droite, ouvre',
          quote: 'Asset History',
          hint: 'L’historique de tes actifs',
          nav: ['Markets', 'Trade', 'Earn'],
          body: [
            { kind: 'menu', items: ['Overview', 'Spot', 'Asset History'] },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 0, item: 2 },
        },
        {
          say: 'L’icône d’export, puis',
          quote: 'Export Transaction Records',
          nav: ['Markets', 'Trade', 'Earn'],
          title: 'Asset History',
          body: [
            { kind: 'button', label: 'Export Transaction Records' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Tes dates, le format CSV, puis',
          quote: 'Generate',
          hint: 'Choisis « Transaction History »',
          nav: ['Markets', 'Trade', 'Earn'],
          title: 'Transaction History',
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['CSV', 'Excel'] },
            { kind: 'button', label: 'Generate', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
        {
          say: 'Quand il est prêt,',
          quote: 'Download',
          hint: 'Si c’est un .zip, ouvre-le d’abord',
          nav: ['Markets', 'Trade', 'Earn'],
          body: [
            { kind: 'row' },
            { kind: 'button', label: 'Download' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      // This page picks Excel; Binance's own download centre offers CSV in
      // the same list, sent as a .zip holding one file (read the same day).
      source: {
        url: 'https://support.cryptact.com/hc/en-us/articles/360002586991-How-to-get-trade-history-from-Binance-Global',
        site: 'support.cryptact.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

export const COINBASE: BankGuide = {
  id: 'coinbase',
  name: 'Coinbase',
  initials: 'C',
  color: '#0a2a8a',
  accent: '#0052ff',
  menu: 'bar',
  aliases: ['coinbase'],
  site: { url: 'https://accounts.coinbase.com/', name: 'coinbase.com' },
  appStore: 'https://apps.apple.com/fr/app/id886427730',
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans les paramètres de ton profil,',
          quote: 'Relevés',
          nav: ['Accueil', 'Mes actifs', 'Trader'],
          title: 'Paramètres',
          body: [
            { kind: 'menu', items: ['Profil', 'Sécurité', 'Relevés'] },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 0, item: 2 },
        },
        {
          say: 'Puis',
          quote: 'Générer un relevé personnalisé',
          nav: ['Accueil', 'Mes actifs', 'Trader'],
          title: 'Relevés',
          body: [
            { kind: 'button', label: 'Générer un relevé personnalisé' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Toutes les dates, le format CSV, puis',
          quote: 'Générer',
          nav: ['Accueil', 'Mes actifs', 'Trader'],
          title: 'Relevés',
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['PDF', 'CSV'] },
            { kind: 'button', label: 'Générer', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      source: {
        url: 'https://help.coinbase.com/fr/coinbase/taxes/tools/statements',
        site: 'help.coinbase.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
    {
      place: 'app',
      steps: [
        {
          say: 'Dans le menu,',
          quote: 'Compte et paramètres',
          nav: [],
          title: 'Menu',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Compte et paramètres' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Puis',
          quote: 'Relevés',
          nav: [],
          title: 'Compte et paramètres',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Relevés' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Toutes les dates, le format CSV, puis',
          quote: 'Générer',
          nav: [],
          title: 'Relevés',
          body: [
            { kind: 'dates' },
            { kind: 'chips', items: ['PDF', 'CSV'] },
            { kind: 'button', label: 'Générer', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      source: {
        url: 'https://help.coinbase.com/fr/coinbase/taxes/tools/statements',
        site: 'help.coinbase.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

export const KRAKEN: BankGuide = {
  id: 'kraken',
  name: 'Kraken',
  initials: 'K',
  color: '#3b2a8f',
  accent: '#7132f5',
  menu: 'bar',
  aliases: ['kraken'],
  site: { url: 'https://pro.kraken.com/', name: 'kraken.com' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Sur Kraken Pro, ton profil, puis',
          quote: 'Statements',
          nav: ['Home', 'Trade', 'Portfolio'],
          body: [
            { kind: 'menu', items: ['Settings', 'Statements', 'Support'] },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 0, item: 1 },
        },
        {
          say: 'En haut à droite,',
          quote: 'Export Statement',
          nav: ['Home', 'Trade', 'Portfolio'],
          title: 'Statements',
          body: [
            { kind: 'button', label: 'Export Statement', filled: true },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Choisis « Ledgers », tes dates, CSV, puis',
          quote: 'Export',
          nav: ['Home', 'Trade', 'Portfolio'],
          body: [
            { kind: 'chips', items: ['Ledgers', 'Trades'] },
            { kind: 'dates' },
            { kind: 'button', label: 'Export', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
        {
          say: 'Quand il est prêt, l’icône',
          quote: 'Download',
          hint: 'Quelques minutes, parfois plus',
          nav: ['Home', 'Trade', 'Portfolio'],
          title: 'Statements',
          body: [
            { kind: 'row' },
            { kind: 'button', label: 'Download' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://support.kraken.com/articles/14320306955668-how-to-export-your-account-history',
        site: 'support.kraken.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

export const BITPANDA: BankGuide = {
  id: 'bitpanda',
  name: 'Bitpanda',
  initials: 'BP',
  color: '#1f4d3a',
  accent: '#1b8a5a',
  menu: 'bar',
  aliases: ['bitpanda'],
  site: { url: 'https://web.bitpanda.com/', name: 'bitpanda.com' },
  appStore: 'https://apps.apple.com/fr/app/id1449018960',
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Touche ton profil, puis',
          quote: 'Historique',
          nav: ['Portefeuille', 'Prix'],
          body: [
            { kind: 'menu', items: ['Profil', 'Historique', 'Réglages'] },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 0, item: 1 },
        },
        {
          say: 'Puis',
          quote: 'Exporter',
          hint: 'Choisis le format CSV',
          nav: ['Portefeuille', 'Prix'],
          title: 'Historique',
          body: [
            { kind: 'button', label: 'Exporter' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
      ],
      source: {
        url: 'https://support.bitpanda.com/hc/en-gb/articles/360000905349-Where-can-I-find-an-overview-of-my-transactions',
        site: 'support.bitpanda.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
    {
      place: 'app',
      steps: [
        {
          say: 'Dans ton profil,',
          quote: 'Historique',
          nav: [],
          title: 'Profil',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Historique' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'En haut à droite,',
          quote: 'Exporter',
          hint: 'Choisis le format CSV',
          nav: [],
          title: 'Historique',
          body: [
            { kind: 'button', label: 'Exporter' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
      ],
      source: {
        url: 'https://support.bitpanda.com/hc/en-gb/articles/360000905349-Where-can-I-find-an-overview-of-my-transactions',
        site: 'support.bitpanda.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

export const CRYPTO_COM: BankGuide = {
  id: 'crypto-com',
  name: 'Crypto.com',
  initials: 'CC',
  color: '#03316c',
  accent: '#1199fa',
  menu: 'bar',
  aliases: ['crypto com'],
  site: { url: 'https://crypto.com/', name: 'crypto.com' },
  appStore: 'https://apps.apple.com/fr/app/id1262148500',
  paths: [
    {
      place: 'app',
      steps: [
        {
          say: 'Sur la page Comptes, en haut à droite,',
          quote: 'Historique',
          nav: [],
          title: 'Comptes',
          body: [
            { kind: 'button', label: 'Historique' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Puis',
          quote: 'Exporter',
          nav: [],
          title: 'Historique',
          body: [
            { kind: 'button', label: 'Exporter' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: '« Portefeuille crypto », tes dates, puis',
          quote: 'Exporter en CSV',
          nav: [],
          title: 'Exporter',
          body: [
            { kind: 'row', label: 'Portefeuille crypto' },
            { kind: 'dates' },
            { kind: 'button', label: 'Exporter en CSV', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
        {
          say: 'Quand il est prêt,',
          quote: 'Télécharger',
          nav: [],
          title: 'Exporter',
          body: [
            { kind: 'row' },
            { kind: 'button', label: 'Télécharger' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://help.crypto.com/fr/articles/3438579-comment-exporter-mon-historique-des-transactions-app',
        site: 'help.crypto.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

export const BITSTAMP: BankGuide = {
  id: 'bitstamp',
  name: 'Bitstamp',
  initials: 'BS',
  color: '#0f5a34',
  accent: '#189f50',
  menu: 'bar',
  aliases: ['bitstamp'],
  site: { url: 'https://www.bitstamp.net/', name: 'bitstamp.net' },
  paths: [
    {
      place: 'site',
      steps: [
        {
          say: 'Dans ton compte, ouvre',
          quote: 'Transactions',
          nav: ['Dashboard', 'Trade', 'Transactions'],
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'nav', index: 2 },
        },
        {
          say: 'En haut à droite,',
          quote: 'Open export options',
          nav: ['Dashboard', 'Trade', 'Transactions'],
          open: 2,
          body: [
            { kind: 'button', label: 'Open export options' },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
        {
          say: 'Tout cocher, tes dates, puis',
          quote: 'Export selection',
          nav: ['Dashboard', 'Trade', 'Transactions'],
          open: 2,
          body: [
            { kind: 'dates' },
            { kind: 'line', width: 'long' },
            { kind: 'button', label: 'Export selection', filled: true },
          ],
          ring: { at: 'body', index: 2 },
        },
      ],
      source: {
        url: 'https://help.waltio.com/en/articles/12353040-bitstamp-file',
        site: 'help.waltio.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

/** The history of a Ledger: what came in and out, beside what it holds. */
export const LEDGER: BankGuide = {
  id: 'ledger',
  name: 'Ledger',
  initials: 'L',
  color: '#1c1d1f',
  accent: '#7c5cff',
  menu: 'bar',
  aliases: ['ledger', 'ledger live', 'ledger wallet'],
  site: { url: 'https://www.ledger.com/', name: 'ledger.com' },
  paths: [
    {
      place: 'app',
      steps: [
        {
          say: 'Sur ton ordinateur, ouvre',
          quote: 'Comptes',
          nav: [],
          title: 'Ledger',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Comptes' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Le menu « … », puis',
          quote: 'Exporter l’historique',
          nav: [],
          title: 'Comptes',
          body: [
            { kind: 'menu', items: ['Exporter l’historique'] },
            { kind: 'row' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0, item: 0 },
        },
        {
          say: 'Coche tout, puis',
          quote: 'Enregistrer',
          nav: [],
          title: 'Exporter',
          body: [
            {
              kind: 'choices',
              as: 'check',
              items: ['Bitcoin', 'Ethereum'],
              chosen: 0,
            },
            { kind: 'button', label: 'Enregistrer', filled: true },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://help.coinledger.io/en/articles/11463666-ledger-wallet-file-import-guide',
        site: 'help.coinledger.io',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  ],
}

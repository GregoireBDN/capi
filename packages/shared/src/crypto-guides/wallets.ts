import type { BankGuide, GuidePath } from '../bank-guides/types'

/*
 * Where a wallet shows what Capi follows it by (#1954): its public address,
 * or for Bitcoin the account's « xpub » line, since a Ledger or a Trezor
 * gives a new Bitcoin address each time and one alone would read empty.
 * Never a private key nor a recovery phrase. Drawn like the export guides,
 * from public pages read on 2027-01-01.
 */

const READ_ON = '2027-01-01'

/** Which coins an address or an « xpub » follows, as Capi reads them. */
export type AddressFamily = 'bitcoin' | 'evm'

/** What a wallet's drawings take from a guide: its name and its colours. */
type Look = Omit<BankGuide, 'paths'>

/** The steps to each address of a wallet. */
export interface AddressGuide extends Look {
  addresses: Partial<Record<AddressFamily, GuidePath>>
}

const LEDGER_LOOK: Look = {
  id: 'ledger',
  name: 'Ledger',
  initials: 'L',
  color: '#1c1d1f',
  accent: '#7c5cff',
  menu: 'bar',
  aliases: ['ledger', 'ledger live', 'ledger wallet'],
  site: { url: 'https://www.ledger.com/', name: 'ledger.com' },
}

export const LEDGER_ADDRESSES: AddressGuide = {
  ...LEDGER_LOOK,
  addresses: {
    bitcoin: {
      place: 'app',
      steps: [
        {
          say: 'Sur ton ordinateur, ouvre ton compte',
          quote: 'Bitcoin',
          nav: [],
          title: 'Comptes',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Bitcoin' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'La clé à molette, puis',
          quote: 'Avancé',
          nav: [],
          title: 'Modifier le compte',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'row', label: 'Avancé' },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Copie la longue ligne',
          quote: 'xpub…',
          nav: [],
          title: 'Avancé',
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: 'xpub6CUGR…' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://help.coinledger.io/en/articles/9572527-how-can-i-import-my-xpub-addresses-into-coinledger',
        site: 'help.coinledger.io',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
    evm: {
      place: 'app',
      steps: [
        {
          say: 'Dans Ledger, touche',
          quote: 'Recevoir',
          nav: [],
          title: 'Ledger',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'button', label: 'Recevoir', filled: true },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Choisis Ethereum, puis copie',
          quote: '0x…',
          nav: [],
          title: 'Recevoir',
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: '0x52…9A41' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://realopen.com/help/ledger/find-address',
        site: 'realopen.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  },
}

export const TREZOR_ADDRESSES: AddressGuide = {
  id: 'trezor',
  name: 'Trezor',
  initials: 'T',
  color: '#0f6148',
  accent: '#0f6148',
  menu: 'bar',
  aliases: ['trezor', 'trezor suite'],
  site: { url: 'https://suite.trezor.io/', name: 'trezor.io' },
  addresses: {
    bitcoin: {
      place: 'app',
      steps: [
        {
          say: 'Dans Trezor Suite, ouvre ton compte',
          quote: 'Bitcoin',
          nav: [],
          title: 'Trezor Suite',
          body: [
            { kind: 'row' },
            { kind: 'row', label: 'Bitcoin' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Dans « Détails »,',
          quote: 'Afficher la clé publique',
          nav: [],
          title: 'Détails',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'button', label: 'Afficher la clé publique' },
            { kind: 'line', width: 'long' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Copie la longue ligne',
          quote: 'zpub…',
          nav: [],
          title: 'Détails',
          body: [
            { kind: 'line', width: 'short' },
            { kind: 'button', label: 'zpub6rFR…' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://trezor.io/learn/a/trezor-suite-public-keys-xpub',
        site: 'trezor.io',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
    evm: {
      place: 'app',
      steps: [
        {
          say: 'Dans Trezor Suite, touche',
          quote: 'Recevoir',
          nav: [],
          title: 'Trezor Suite',
          body: [
            { kind: 'line', width: 'medium' },
            { kind: 'button', label: 'Recevoir', filled: true },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 1 },
        },
        {
          say: 'Choisis Ethereum, puis',
          quote: 'Copier',
          nav: [],
          title: 'Recevoir',
          body: [
            { kind: 'line', width: 'long' },
            { kind: 'button', label: 'Copier' },
            { kind: 'line', width: 'medium' },
          ],
          ring: { at: 'body', index: 1 },
        },
      ],
      source: {
        url: 'https://trezor.io/guides/sending-receiving-staking-funds/sending-receiving/receive-crypto-in-trezor-suite',
        site: 'trezor.io',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  },
}

export const METAMASK_ADDRESSES: AddressGuide = {
  id: 'metamask',
  name: 'MetaMask',
  initials: 'M',
  color: '#33251c',
  accent: '#c0500c',
  menu: 'bar',
  aliases: ['metamask', 'meta mask'],
  site: { url: 'https://metamask.io/', name: 'metamask.io' },
  appStore: 'https://apps.apple.com/fr/app/id1438144202',
  addresses: {
    evm: {
      place: 'app',
      steps: [
        {
          say: 'Sous le nom de ton compte, touche',
          quote: '0x…',
          hint: 'Elle est copiée aussitôt',
          nav: [],
          title: 'Compte 1',
          body: [
            { kind: 'button', label: '0x52…9A41' },
            { kind: 'line', width: 'medium' },
            { kind: 'row' },
          ],
          ring: { at: 'body', index: 0 },
        },
      ],
      source: {
        url: 'https://support.metamask.com/configure/wallet/how-to-copy-your-metamask-account-public-address-',
        site: 'support.metamask.com',
        readOn: READ_ON,
      },
      checkedOn: null,
    },
  },
}

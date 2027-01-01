import { describe, expect, it } from 'vitest'
import { addressBody, addressRefusal, pastedAddress } from './crypto-address'

/** Public test vectors only (BIP32 test vector 1, EIP-55 example). */
const XPUB =
  'xpub661MyMwAqRbcFtXgS5sYJABqqG9YLmC4Q1Rdap9gSE8NqtwybGhePY2gZ29ESFjqJoCu1Rupje8YtGqsefD265TMg7usUDFdp6W1EGMcet8'
const ADDRESS = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed'
const BIP84_ADDRESS = 'bc1qcr8te4kr609gcawutmrza0j4xv80jy8z306fyu'

describe('pastedAddress', () => {
  it('says what it is in a few words', () => {
    expect(pastedAddress('  ')).toBeNull()
    expect(pastedAddress(ADDRESS)).toMatchObject({ tone: 'ok' })
    expect(pastedAddress(XPUB)?.text).toBe('Tout ton compte Bitcoin')
    expect(pastedAddress(BIP84_ADDRESS)?.text).toMatch(/elle seule/)
    expect(pastedAddress('bonjour')?.tone).toBe('wrong')
  })

  it('stops a recovery phrase and a private key', () => {
    const phrase = Array.from({ length: 12 }, () => 'abandon').join(' ')
    expect(pastedAddress(phrase)?.tone).toBe('danger')
    expect(pastedAddress('a'.repeat(64))?.tone).toBe('danger')
  })
})

describe('addressBody', () => {
  it('reads an Ethereum address everywhere, and looks for the xpub’s', () => {
    expect(addressBody(` ${ADDRESS} `)).toMatchObject({
      publicKey: ADDRESS,
      chains: expect.arrayContaining(['ethereum', 'base', 'bsc']) as string[],
      label: null,
    })
    expect(addressBody(XPUB)).toMatchObject({
      chains: ['bitcoin'],
      addressType: 'detect',
    })
  })
})

describe('addressRefusal', () => {
  it('never shows the API’s own words', () => {
    const said = (status: number, apiMessage = '') =>
      addressRefusal({ status, apiMessage })
    expect(said(409)).toMatch(/déjà/)
    expect(said(400, 'Bad checksum')).toMatch(/Mal recopiée/)
    expect(said(400, 'This looks like a private key')).toMatch(/secret/)
    expect(said(400, 'Other')).toBe('Adresse pas reconnue')
    expect(said(500)).toMatch(/réessaie/)
    expect(addressRefusal(null)).toMatch(/connexion/)
  })
})

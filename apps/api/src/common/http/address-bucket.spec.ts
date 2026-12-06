import { describe, expect, it } from 'vitest'
import { addressBucket } from './address-bucket'

describe('addressBucket', () => {
  it('keeps an IPv4 address as is', () => {
    expect(addressBucket('192.0.2.10')).toBe('192.0.2.10')
  })

  it('counts an IPv6 address by its /64, however it is written', () => {
    const bucket = '2001:db8:aa:1::/64'
    expect(addressBucket('2001:db8:aa:1::1')).toBe(bucket)
    expect(addressBucket('2001:0db8:00aa:0001:ffff:1:2:3')).toBe(bucket)
    expect(addressBucket('2001:DB8:AA:1:abcd::')).toBe(bucket)
    expect(addressBucket('2001:db8:aa:1:0:0:0:9%eth0')).toBe(bucket)
    expect(addressBucket('2001:db8:aa:2::1')).toBe('2001:db8:aa:2::/64')
    expect(addressBucket('::1')).toBe('0:0:0:0::/64')
    expect(addressBucket('2001:db8::')).toBe('2001:db8:0:0::/64')
  })

  it('reads an IPv4-mapped IPv6 address as its IPv4 address', () => {
    expect(addressBucket('::ffff:192.0.2.10')).toBe('192.0.2.10')
    expect(addressBucket('::ffff:c000:20a')).toBe('192.0.2.10')
  })

  it('keeps anything else as given', () => {
    expect(addressBucket(undefined)).toBe('')
    expect(addressBucket('not-an-address')).toBe('not-an-address')
  })
})

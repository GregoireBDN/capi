import { isIPv4, isIPv6 } from 'node:net'

/**
 * The bucket a client address is counted in by the per-address limits
 * (#824): an IPv4 address as is, an IPv6 address by its /64. One IPv6
 * client (a home line, a phone, a cloud server) is handed a whole /64, so
 * counting each address alone would let it change address on every request.
 * An IPv4-mapped IPv6 address (`::ffff:192.0.2.1`) is its IPv4 address.
 * Anything else (no address, a test stub) is kept as given.
 */
export function addressBucket(ip: string | undefined): string {
  if (!ip) return ''
  const address = ip.replace(/%.*$/, '') // drop a zone id (fe80::1%eth0)
  if (!isIPv6(address)) return ip
  const groups = expandIPv6(address)
  if (
    groups.slice(0, 5).every((group) => group === 0) &&
    groups[5] === 0xffff
  ) {
    const v4 = `${groups[6] >> 8}.${groups[6] & 0xff}.${groups[7] >> 8}.${groups[7] & 0xff}`
    if (isIPv4(v4)) return v4
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(':')}::/64`
}

/** The eight 16-bit groups of a valid IPv6 address. */
function expandIPv6(address: string): number[] {
  let text = address.toLowerCase()
  // A trailing dotted IPv4 part (::ffff:1.2.3.4) is two groups.
  const v4 = /(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(text)
  if (v4) {
    const [a, b, c, d] = v4.slice(1).map(Number)
    text = `${text.slice(0, v4.index)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`
  }
  const [head, tail] = text.split('::')
  const left = head ? head.split(':') : []
  const right = tail === undefined ? [] : tail ? tail.split(':') : []
  const missing = tail === undefined ? 0 : 8 - left.length - right.length
  return [...left, ...Array<string>(missing).fill('0'), ...right].map((group) =>
    Number.parseInt(group, 16),
  )
}

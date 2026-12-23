import type { ConnectedAccountKind } from '../schema/domain-enums'

/**
 * How the demo bank provider (#1314) names what it connects: shared by the
 * provider, which holds nothing, and by the seed of the demo connection.
 */
export const DEMO_BANK_PROVIDER = 'demo'

export function demoConsentRef(bank: string): string {
  return `consent:${bank}`
}

export function demoAccountRef(
  bank: string,
  kind: ConnectedAccountKind,
): string {
  return `${kind}:${bank}`
}

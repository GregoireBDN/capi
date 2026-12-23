import type { ReactNode } from 'react'
import { walletFill } from './wallet'

/**
 * The top of a subscription's panel, being edited (#1253) or followed
 * (#1263): a card filled with its section's colour, like that section's tile
 * on the page.
 */
export function HeroCard({
  color,
  children,
}: {
  color: string
  children: ReactNode
}) {
  return (
    <section
      aria-label="Résumé"
      data-slot="recurring-hero"
      className="rounded-card space-y-4 p-4 text-white"
      style={{
        background: walletFill(color),
        boxShadow: `0 14px 28px -14px color-mix(in oklab, ${color} 80%, black)`,
      }}
    >
      {children}
    </section>
  )
}

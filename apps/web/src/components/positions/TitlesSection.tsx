import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import type { ComponentProps } from 'react'
import { LinesCard } from './LinesCard'
import type { PositionPanel } from './panel'
import { PositionSheets } from './PositionSheets'
import { PricesSheet } from './PricesSheet'
import { positionsQuery } from './queries'

/**
 * The titles of a PEA (#413, the owner's « A. Comme le Crypto ») or a
 * compte-titres (#414), alike: the list, and the panel a tap opens. An
 * archived account's titles are still read.
 */
export function TitlesSection({
  account,
  writable,
  today,
  pricing,
  onPricingChange,
}: Pick<
  ComponentProps<typeof PositionSheets>,
  'account' | 'writable' | 'today'
> & {
  /** Every price typed by hand, in one panel: the page's round key (#1990). */
  pricing: boolean
  onPricingChange: (open: boolean) => void
}) {
  const positions = useQuery(positionsQuery(account.id))
  const [panel, setPanel] = useState<PositionPanel | null>(null)
  return (
    <>
      <LinesCard accountId={account.id} writable={writable} onOpen={setPanel} />
      <PositionSheets
        account={account}
        positions={positions.data}
        writable={writable}
        today={today}
        panel={panel}
        onClose={() => setPanel(null)}
      />
      <PricesSheet
        accountId={account.id}
        open={pricing}
        onOpenChange={onPricingChange}
      />
    </>
  )
}

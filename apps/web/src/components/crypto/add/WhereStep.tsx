import { CRYPTO_PLACE_KINDS } from '@capi/shared/crypto-places'
import type { CryptoPlaceKind } from '@capi/shared/crypto-places'
import { ArrowLeftRightIcon, PencilLineIcon, WalletIcon } from 'lucide-react'
import { Way } from '#/components/steps'
import { AddPage } from './frame'

/**
 * « Elles sont où ? » (#1954): a platform or a wallet, each with its own
 * list (the owner, 2027-01-01), or coins typed alone.
 */
export function WhereStep({
  onKind,
  onType,
  onBack,
}: {
  onKind: (kind: CryptoPlaceKind) => void
  onType: () => void
  onBack?: () => void
}) {
  return (
    <AddPage title="Elles sont où ?" onBack={onBack}>
      <div className="grid gap-3">
        <Way
          icon={<ArrowLeftRightIcon />}
          label={CRYPTO_PLACE_KINDS.platform.way}
          onSelect={() => onKind('platform')}
        />
        <Way
          icon={<WalletIcon />}
          label={CRYPTO_PLACE_KINDS.wallet.way}
          onSelect={() => onKind('wallet')}
        />
        <Way
          icon={<PencilLineIcon />}
          label="Taper mes cryptos"
          onSelect={onType}
        />
      </div>
    </AddPage>
  )
}

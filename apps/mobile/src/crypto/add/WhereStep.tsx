import { CRYPTO_PLACE_KINDS } from '@capi/shared/crypto-places'
import type { CryptoPlaceKind } from '@capi/shared/crypto-places'
import { ArrowLeftRight, PencilLine, Wallet } from 'lucide-react-native'
import { Way } from '#/steps/parts'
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
      <Way
        icon={ArrowLeftRight}
        label={CRYPTO_PLACE_KINDS.platform.way}
        onPress={() => onKind('platform')}
      />
      <Way
        icon={Wallet}
        label={CRYPTO_PLACE_KINDS.wallet.way}
        onPress={() => onKind('wallet')}
      />
      <Way icon={PencilLine} label="Taper mes cryptos" onPress={onType} />
    </AddPage>
  )
}

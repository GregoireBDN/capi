import { BLOCK_NAMES, flowShare } from '@capi/shared/money-flow'
import { formatWholeEuros } from '@capi/shared/money'
import { View } from 'react-native'
import type { MoneyFlowDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Disc } from '#/ui/Disc'
import { usePairFits } from '#/ui/KeyPair'
import { Row } from '#/ui/Row'
import { BLOCK_LOOKS } from './looks'
import { openBlock } from './open'

/** A card per block, its share and its amount, opening the block's page. */
export function FlowBlocks({ data }: { data: MoneyFlowDto }) {
  const theme = useTheme()
  // The narrowest phones keep the room for the name, read whole.
  const roomy = usePairFits()
  const total = data.blocks.reduce((sum, block) => sum + block.amountCents, 0)
  return (
    <View style={{ gap: 11 }}>
      {data.blocks.map(({ key, amountCents }) => (
        <Row
          key={key}
          card
          leading={
            roomy && (
              <Disc
                icon={BLOCK_LOOKS[key].icon}
                color={theme[BLOCK_LOOKS[key].tone]}
                size={44}
              />
            )
          }
          title={BLOCK_NAMES[key]}
          subtitle={flowShare(amountCents, total)}
          amount={formatWholeEuros(amountCents)}
          onPress={() => openBlock(key, data.month)}
        />
      ))}
    </View>
  )
}

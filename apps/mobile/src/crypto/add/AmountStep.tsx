import type { CryptoCoin } from '@capi/shared/crypto-add'
import { formatPrice } from '@capi/shared/crypto-format'
import type { CryptoPlace } from '@capi/shared/crypto-places'
import { formatCents } from '@capi/shared/money'
import { View } from 'react-native'
import type { ValuedHoldingDto } from '#/api/types.gen'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { HOLDING_BADGE, HoldingAmount, HoldingRow } from '#/steps/HoldingAmount'
import { TextInput } from '#/ui/covered'
import { face, LARGEST_TEXT, T } from '#/ui/T'
import { CoinLogo } from '../CoinLogo'
import { OwnPage, useInPanel } from './frame'
import { PlaceMark } from './PlaceMark'
import { useAmount } from './use-amount'

/**
 * « Combien tu en as ? » of a coin (#1954): what one is worth and all of
 * them, from the day's price, or from the one typed when none is known.
 * Kept at once, in the account made with its first coin.
 */
export function AmountStep({
  coin,
  place,
  line,
  account,
  onDone,
  onBack,
}: {
  coin: CryptoCoin
  place: CryptoPlace | null
  /** What is held of it already, to correct. */
  line: ValuedHoldingDto | undefined
  /** The account it goes to, made when there is none yet. */
  account: () => Promise<string>
  onDone: () => void
  onBack: () => void
}) {
  const inPanel = useInPanel()
  const held = useAmount({ coin, line, account, onDone })
  const { amount, keep, drop } = held
  const failed = keep.error ?? drop.error
  const addLabel = line ? 'Enregistrer' : 'Ajouter'
  const remove = line && (() => drop.mutate())
  const add = {
    label: addLabel,
    disabled: !amount.ready,
    busy: keep.isPending,
    onPress: () => keep.mutate(),
  }
  return (
    <OwnPage
      title={'Combien tu en as\u00a0?'}
      mark={inPanel && place ? <PlaceMark place={place} /> : undefined}
      onBack={onBack}
      next={add}
      other={
        remove && { label: 'Retirer', busy: drop.isPending, onPress: remove }
      }
    >
      <HoldingAmount
        keys={!inPanel}
        title={inPanel ? null : undefined}
        badge={<CoinLogo symbol={coin.symbol} size={HOLDING_BADGE} />}
        name={coin.name}
        unit={coin.symbol.toUpperCase()}
        value={held.typed.quantity}
        onChange={(quantity) => held.type({ quantity })}
        addLabel={addLabel}
        onAdd={add.onPress}
        onBack={onBack}
        onRemove={remove}
        disabled={add.disabled}
        busy={keep.isPending || drop.isPending}
        failure={failed && saveFailure(failed)}
      >
        <WorthRows unit={coin.symbol.toUpperCase()} held={held} />
        {inPanel && (
          <TypedRow
            label="Payé en tout"
            value={held.typed.paid}
            onChange={(paid) => held.type({ paid })}
          />
        )}
      </HoldingAmount>
    </OwnPage>
  )
}

/** What one is worth, known or typed, and all of them. */
function WorthRows({
  unit,
  held: { typed, type, amount, asksPrice },
}: {
  unit: string
  held: ReturnType<typeof useAmount>
}) {
  return (
    <>
      {asksPrice ? (
        <TypedRow
          label={`Prix d’un ${unit}`}
          value={typed.price}
          onChange={(price) => type({ price })}
        />
      ) : (
        <HoldingRow label={`Un ${unit}`}>
          {amount.priceEur === null ? '…' : formatPrice(amount.priceEur)}
        </HoldingRow>
      )}
      <HoldingRow label="En tout">
        {amount.totalCents === null ? '—' : formatCents(amount.totalCents)}
      </HoldingRow>
    </>
  )
}

/** A row whose figure is typed, in euros. */
function TypedRow({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const theme = useTheme()
  return (
    <HoldingRow label={label}>
      <View
        style={{
          height: 44,
          gap: 4,
          borderRadius: 14,
          paddingHorizontal: 12,
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: theme.control,
        }}
      >
        <TextInput
          accessibilityLabel={`${label}, en euros`}
          keyboardType="decimal-pad"
          placeholder="0,00"
          placeholderTextColor={theme.muted}
          value={value}
          onChangeText={onChange}
          maxFontSizeMultiplier={LARGEST_TEXT}
          style={{
            width: 96,
            height: 44,
            padding: 0,
            textAlign: 'right',
            fontFamily: face(600),
            fontSize: 18,
            color: theme.foreground,
          }}
        />
        <T weight={600}>€</T>
      </View>
    </HoldingRow>
  )
}

import { parseQuantityInput } from '@capi/shared/crypto-format'
import { WELCOME_COINS } from '@capi/shared/welcome-worth'
import { Search } from 'lucide-react-native'
import { useRef, useState } from 'react'
import { AmountField } from '#/add/AmountField'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { AssetSearch } from '#/crypto/AssetSearch'
import type { Asset } from '#/crypto/AssetSearch'
import { CoinLogo } from '#/crypto/CoinLogo'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'
import { cryptoAccount } from './flow'
import { Key, PickRow, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

/** A quantity as it is typed: digits, one comma, up to 18 decimals. */
const typedQuantity = (text: string) => {
  const next = text.replace('.', ',')
  return /^[\d\s]{0,20}(?:,\d{0,18})?$/u.test(next) ? next : null
}

/** The figure's size: smaller as the quantity grows, on one line. */
const sizeOf = (typed: string) =>
  Math.max(Math.min(52, Math.round(440 / Math.max(typed.length, 1))), 18)

/**
 * A crypto account from « Tu as » (#1910): which coin, one a line or
 * searched, then how much of it. Nothing else is asked: its value comes
 * from the day's price.
 */
export function CoinStep({
  onDone,
  onBack,
}: {
  onDone: () => void
  onBack: () => void
}) {
  const theme = useTheme()
  const [searching, setSearching] = useState(false)
  const [coin, setCoin] = useState<Asset | null>(null)
  const [typed, setTyped] = useState('')
  const made = useRef<string | null>(null)
  const { busy, failure, run } = useAttempt()
  const quantity = parseQuantityInput(typed)
  const ready = quantity !== null && /[1-9]/.test(quantity)
  const save = () =>
    void run(async () => {
      if (!coin || !ready) return
      await cryptoAccount(coin, quantity, made)
      haptic.done()
      onDone()
    }, 'Pas enregistré, réessaie')
  if (!coin)
    return (
      <>
        <Rise at={0}>
          <Title title="Quelle crypto ?" />
        </Rise>
        <Rise at={1}>
          {searching ? (
            <AssetSearch onPick={setCoin} />
          ) : (
            <Card style={{ padding: 6 }}>
              {WELCOME_COINS.map((one) => (
                <PickRow
                  key={one.id}
                  mark={<CoinLogo symbol={one.symbol} size={32} />}
                  label={one.name}
                  onPress={() => setCoin(one)}
                />
              ))}
              <PickRow
                icon={Search}
                label="Une autre"
                onPress={() => setSearching(true)}
              />
            </Card>
          )}
        </Rise>
        <Foot>
          <Key
            quiet
            label="Retour"
            onPress={searching ? () => setSearching(false) : onBack}
          />
        </Foot>
      </>
    )
  return (
    <>
      <Rise at={0}>
        <Title title={coin.name} note="Combien tu en as ?" />
      </Rise>
      <Rise at={1}>
        <Card
          style={{
            paddingVertical: 28,
            flexDirection: 'row',
            alignItems: 'baseline',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          <AmountField
            autoFocus
            label={`Quantité, ${coin.name}`}
            value={typed}
            onChange={setTyped}
            read={typedQuantity}
            size={sizeOf(typed)}
            weight="figure"
            color={typed ? theme.foreground : theme.muted}
          />
          <T size={22} weight={600} color={theme.muted}>
            {coin.symbol}
          </T>
        </Card>
      </Rise>
      <Failure>{failure}</Failure>
      <Foot>
        <KeyPair
          back={<Key quiet label="Retour" onPress={() => setCoin(null)} />}
          on={
            <Key
              label="Continuer"
              busy={busy}
              disabled={!ready}
              onPress={save}
            />
          }
        />
      </Foot>
    </>
  )
}

import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, View } from 'react-native'
import type { CryptoAssetDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { CoinLogo } from './CoinLogo'
import { assetSearchQuery } from './queries'

const SEARCH_DELAY_MS = 300

export type Asset = Pick<CryptoAssetDto, 'id' | 'symbol' | 'name'>

/** `value`, once it has stopped changing for a moment. */
export function useSettled(value: string) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), SEARCH_DELAY_MS)
    return () => clearTimeout(timer)
  }, [value])
  return settled
}

/** A few muted words where the results would be. */
function Said({ children }: { children: string }) {
  const theme = useTheme()
  return (
    <T size={16} color={theme.muted} style={{ padding: 16 }}>
      {children}
    </T>
  )
}

/**
 * An asset searched by name or ticker, from two letters: the field alone
 * on its page, the results under it, a tap picks one.
 */
export function AssetSearch({ onPick }: { onPick: (asset: Asset) => void }) {
  const theme = useTheme()
  const [text, setText] = useState('')
  const asked = useSettled(text.trim())
  const search = useQuery(assetSearchQuery(asked))
  const results = search.data ?? []
  return (
    <View style={{ gap: 12 }}>
      <TextField
        icon={Search}
        label="Bitcoin, ETH…"
        value={text}
        onChange={setText}
        autoFocus
        autoCapitalize="none"
        returnKeyType="search"
      />
      {search.isFetching && <ActivityIndicator color={theme.muted} />}
      {asked.length >= 2 && !search.isPending && (
        <Card style={{ paddingVertical: 4 }}>
          {search.isError ? (
            <Said>Recherche indisponible. Réessayez.</Said>
          ) : results.length === 0 ? (
            <Said>Aucun actif trouvé.</Said>
          ) : (
            results.map((asset) => (
              <Press
                key={asset.id}
                sink={0.98}
                accessibilityLabel={`${asset.symbol}, ${asset.name}`}
                onPress={() => {
                  haptic.choice()
                  onPick(asset)
                }}
                style={{
                  minHeight: 56,
                  gap: 12,
                  paddingVertical: 8,
                  paddingHorizontal: 14,
                  flexDirection: 'row',
                  alignItems: 'center',
                }}
              >
                <CoinLogo symbol={asset.symbol} size={36} />
                <T weight={600}>{asset.symbol}</T>
                <T color={theme.muted} numberOfLines={1} style={{ flex: 1 }}>
                  {asset.name}
                </T>
                {asset.rank !== null && (
                  <T size={15} color={theme.muted} tabular>
                    {`n° ${asset.rank}`}
                  </T>
                )}
              </Press>
            ))
          )}
        </Card>
      )}
    </View>
  )
}

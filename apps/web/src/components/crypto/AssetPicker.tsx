import { InputGroup, InputGroupAddon, InputGroupInput, Spinner } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { SearchIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { CryptoAssetDto } from '#/api/types.gen'
import { AssetBadge } from './AssetBadge'
import { assetSearchQuery } from './queries'

const SEARCH_DELAY_MS = 300

export type Asset = Pick<CryptoAssetDto, 'id' | 'symbol' | 'name'>

/** What a search of coins finds, asked once the typing pauses. */
export function useAssetSearch(typed: string) {
  const query = useDebounced(typed.trim(), SEARCH_DELAY_MS)
  const search = useQuery(assetSearchQuery(query))
  return { query, search }
}

function useDebounced(value: string, delay: number) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Search field and result list; the provider (or a built-in list) answers. */
export function AssetPicker({
  id,
  invalid,
  onPick,
  fill = false,
}: {
  id: string
  invalid: boolean
  onPick: (asset: Asset) => void
  /**
   * The results run down the rest of the screen they are alone on (and
   * scroll with it) instead of a short box of their own.
   */
  fill?: boolean
}) {
  const [text, setText] = useState('')
  const { query, search } = useAssetSearch(text)
  const results = search.data ?? []

  return (
    <div className="space-y-2">
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon aria-hidden />
        </InputGroupAddon>
        <InputGroupInput
          id={id}
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Bitcoin, ETH…"
          value={text}
          aria-invalid={invalid}
          onChange={(event) => setText(event.target.value)}
        />
        {search.isFetching && (
          <InputGroupAddon align="inline-end">
            <Spinner />
          </InputGroupAddon>
        )}
      </InputGroup>
      {query.length >= 2 && !search.isPending && (
        <ul
          aria-label="Résultats"
          className={cn(
            'card-surface rounded-card space-y-1 py-1',
            !fill && 'max-h-56 overflow-y-auto',
          )}
        >
          {search.isError ? (
            <li className="text-muted-foreground p-3 text-sm">
              Recherche indisponible. Réessayez.
            </li>
          ) : results.length === 0 ? (
            <li className="text-muted-foreground p-3 text-sm">
              Aucun actif trouvé.
            </li>
          ) : (
            results.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  className={cn(
                    'hover:bg-muted/50 focus-visible:ring-ring flex w-full items-center gap-2 px-3 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset',
                    fill && 'min-h-11',
                  )}
                  onClick={() => onPick(asset)}
                >
                  <AssetBadge symbol={asset.symbol} size="sm" />
                  <span className="font-medium">{asset.symbol}</span>
                  <span className="text-muted-foreground min-w-0 truncate">
                    {asset.name}
                  </span>
                  {asset.rank !== null && (
                    <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                      n° {asset.rank}
                    </span>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}

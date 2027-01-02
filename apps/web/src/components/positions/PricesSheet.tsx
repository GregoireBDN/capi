import { currentDay } from '@capi/shared/calendar'
import { lastPriceFacts } from '@capi/shared/panel-facts'
import { shortName } from '@capi/shared/positions'
import {
  pricedByHand,
  PRICES,
  pricesSaved,
  pricesWalk,
} from '@capi/shared/title-prices'
import type { TypedPrices } from '@capi/shared/title-prices'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRightIcon } from 'lucide-react'
import { useState } from 'react'
import type { PositionLineDto } from '#/api/types.gen'
import { MoneySheet, useWhileOpen } from '#/components/sheets'
import { toast } from '#/lib/toast'
import { afterPositionsChanged, positionsQuery, setPrices } from './queries'
import { titleBadge } from './TitleBadge'

const NONE: readonly PositionLineDto[] = []

/** The titles of a PEA or a compte-titres whose price is typed by hand. */
export function usePricedByHand(accountId: string): readonly PositionLineDto[] {
  const { data } = useQuery(positionsQuery(accountId))
  return data ? pricedByHand(data.lines) : NONE
}

/**
 * « Mettre à jour les prix » (#1990): today's price of every title that has
 * none coming by itself, one at a time like « Mes soldes » (the owner's
 * « Un par un », 2027-01-02): the title in the middle of the card's edge, the
 * others beside it with a ✓ once typed, « Suivant » then « Enregistrer ».
 * Only the prices typed are saved, all or none.
 */
export function PricesSheet({
  accountId,
  open,
  onOpenChange,
}: {
  accountId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const lines = useWhileOpen(open, usePricedByHand(accountId))
  const [opened, setOpened] = useState(0)
  const [was, setWas] = useState(open)
  // Fresh at every opening, on the first title.
  if (was !== open) {
    setWas(open)
    if (open) setOpened(opened + 1)
  }
  if (lines.length === 0) return null
  return <Walk key={opened} {...{ accountId, lines, open, onOpenChange }} />
}

function Walk({
  accountId,
  lines,
  open,
  onOpenChange,
}: {
  accountId: string
  lines: readonly PositionLineDto[]
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState<TypedPrices>({})
  const [at, setAt] = useState(0)
  const line = lines[Math.min(at, lines.length - 1)]
  const name = shortName(line.name)
  const { prices, done, wrong, saves, ready } = pricesWalk(lines, typed, at)
  const save = useMutation({
    mutationFn: () => setPrices(accountId, { prices }),
    onSuccess: async () => {
      toast.success(pricesSaved(prices.length))
      onOpenChange(false)
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error(PRICES.failed),
  })
  return (
    <MoneySheet
      open={open}
      onClose={() => onOpenChange(false)}
      title={PRICES.open}
      description="Le prix d’un titre en euros, d’après votre espace client ou un site de bourse."
      badge={titleBadge(line)}
      walk={
        lines.length > 1
          ? {
              badges: lines.map((title) => ({
                ...titleBadge(title),
                id: title.isin,
                name: shortName(title.name),
                done: done.has(title.isin),
              })),
              current: at,
              onGo: setAt,
            }
          : undefined
      }
      name={name}
      gesture={PRICES.gesture}
      facts={lastPriceFacts(line, currentDay())}
      amount={{
        kind: 'price',
        label: `Prix de ${name} aujourd’hui`,
        value: typed[line.isin] ?? '',
        onChange: (text) =>
          setTyped((before) => ({ ...before, [line.isin]: text })),
        error: wrong.has(line.isin) ? PRICES.wrong : undefined,
      }}
      main={saves ? undefined : { icon: ChevronRightIcon, label: 'Suivant' }}
      // A title passed over keeps its price: « Suivant » always goes on.
      disabled={saves && !ready}
      loading={save.isPending}
      unsaved={done.size > 0}
      onSubmit={() => (saves ? save.mutate() : setAt(at + 1))}
    />
  )
}

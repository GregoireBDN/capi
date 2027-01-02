import { lastPriceFacts } from '@capi/shared/panel-facts'
import { shortName } from '@capi/shared/positions'
import { PRICES, pricesSaved, pricesWalk } from '@capi/shared/title-prices'
import type { TypedPrices } from '@capi/shared/title-prices'
import { ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import type { PositionLineDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { savePrices } from './queries'
import { titleBadge } from './TitleBadge'
import { useSave } from './use-save'

/**
 * « Mettre à jour les prix » (#1990): today's price of every title that has
 * none coming by itself, one at a time like « Mes soldes » (the owner's
 * « Un par un », 2027-01-02): the others beside it with a ✓ once typed,
 * « Suivant » then « Enregistrer ». Only the prices typed are saved, all or
 * none.
 */
export function PricesPanel({
  accountId,
  lines,
  today,
}: {
  accountId: string
  lines: readonly PositionLineDto[]
  today: string
}) {
  const [typed, setTyped] = useState<TypedPrices>({})
  const [at, setAt] = useState(0)
  const { busy, refusal, run } = useSave()
  const line = lines[Math.min(at, lines.length - 1)]
  const name = shortName(line.name)
  const { prices, done, wrong, saves, ready } = pricesWalk(lines, typed, at)
  const walk = {
    badges: lines.map((title) => ({
      ...titleBadge(title),
      id: title.isin,
      name: shortName(title.name),
      done: done.has(title.isin),
    })),
    current: at,
    onGo: setAt,
  }
  return (
    <MoneyForm
      badge={titleBadge(line)}
      walk={lines.length > 1 ? walk : undefined}
      name={name}
      gesture={PRICES.gesture}
      facts={lastPriceFacts(line, today)}
      amount={{
        label: `Prix de ${name} aujourd’hui, en euros`,
        value: typed[line.isin] ?? '',
        onChange: (text) =>
          setTyped((before) => ({ ...before, [line.isin]: text })),
        exact: true,
        autoFocus: true,
        error: wrong.has(line.isin) ? PRICES.wrong : undefined,
      }}
      refusal={refusal}
      save={
        saves
          ? {
              busy,
              disabled: !ready,
              onSave: () =>
                void run(
                  () => savePrices(accountId, { prices }),
                  pricesSaved(prices.length),
                ),
            }
          : {
              // A title passed over keeps its price.
              icon: ChevronRight,
              label: 'Suivant',
              onSave: () => {
                haptic.key()
                setAt(at + 1)
              },
            }
      }
    />
  )
}

import { decimalToInput, formatPrice } from '@capi/shared/crypto-format'
import { formatCalendarDate } from '@capi/shared/money'
import { lastPriceFacts } from '@capi/shared/panel-facts'
import { readPrice, shortName } from '@capi/shared/positions'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import type { PositionLineDto } from '#/api/types.gen'
import { titleBadge } from './TitleBadge'
import { savePrice } from './queries'
import { useSave } from './use-save'

/**
 * The price of one on a day, typed by hand (« manuel », #413): the
 * price as exact text, then its day, today at the latest.
 */
export function PriceForm({
  line,
  today,
  onBack,
}: {
  line: PositionLineDto
  today: string
  /** Back to the title, by ‹ or once saved. */
  onBack: () => void
}) {
  const [text, setText] = useState(() =>
    line.priceEur ? decimalToInput(line.priceEur) : '',
  )
  const [day, setDay] = useState(today)
  const { busy, refusal, run } = useSave(onBack)
  const price = readPrice(text)
  const name = shortName(line.name)
  return (
    <MoneyForm
      badge={titleBadge(line)}
      onBack={onBack}
      name={name}
      gesture="Prix d’un titre"
      facts={lastPriceFacts(line, today)}
      amount={{
        label: 'Prix d’un titre, en euros',
        value: text,
        onChange: setText,
        exact: true,
        autoFocus: true,
        error:
          text.trim() !== '' && price === null
            ? 'Prix invalide (ex. 498,32)'
            : undefined,
      }}
      day={{ value: day, onChange: setDay, today }}
      refusal={refusal}
      save={{
        busy,
        disabled: price === null,
        onSave: () => {
          if (price === null) return
          void run(
            () => savePrice(line.isin, day, price),
            `${formatPrice(price)} au ${formatCalendarDate(day)} · ${name}`,
          )
        },
      }}
    />
  )
}

import { decimalToInput, formatPrice } from '@capi/shared/crypto-format'
import { formatCalendarDate } from '@capi/shared/money'
import { lastPriceFacts } from '@capi/shared/panel-facts'
import { readPrice, shortName, tickerOf } from '@capi/shared/positions'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import type { PositionLineDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { lineColor } from './Lines'
import { savePrice } from './queries'
import { useSave } from './use-save'

/**
 * The price of one part on a day, typed by hand (« manuel », #413): the
 * price as exact text, then its day, today at the latest.
 */
export function PriceForm({
  line,
  index,
  today,
}: {
  line: PositionLineDto
  /** Its place among the account's lines: its colour. */
  index: number
  today: string
}) {
  const theme = useTheme()
  const [text, setText] = useState(() =>
    line.priceEur ? decimalToInput(line.priceEur) : '',
  )
  const [day, setDay] = useState(today)
  const { busy, refusal, run } = useSave()
  const price = readPrice(text)
  const name = shortName(line.name)
  return (
    <MoneyForm
      badge={{ letters: tickerOf(line), color: lineColor(index, theme) }}
      name={name}
      gesture="Prix d’une part"
      facts={lastPriceFacts(line, today)}
      amount={{
        label: 'Cours d’une part, en euros',
        value: text,
        onChange: setText,
        exact: true,
        autoFocus: true,
        error:
          text.trim() !== '' && price === null
            ? 'Cours invalide (ex. 498,32)'
            : undefined,
      }}
      day={{ value: day, onChange: setDay }}
      today={today}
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

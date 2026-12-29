import { parseAmountToCents } from '@capi/shared/amounts'
import { currentDay } from '@capi/shared/calendar'
import { router } from 'expo-router'
import { ChartCandlestick, ChartLine, Building2 } from 'lucide-react-native'
import { useState } from 'react'
import { MoneyForm } from '#/amount/MoneyForm'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Sheet } from '#/ui/Sheet'

/** A money panel (#1631): its card, its big figure, a day, a choice. */
export default function MoneyPanel() {
  const theme = useTheme()
  const today = currentDay()
  const [amount, setAmount] = useState('13800')
  const [day, setDay] = useState(today)
  const [line, setLine] = useState('none')
  const close = () => {
    haptic.done()
    router.back()
  }
  return (
    <Sheet>
      <MoneyForm
        badge={{ icon: ChartCandlestick, color: theme.chart7 }}
        name="PEA"
        gesture="Montant investi"
        facts={[
          { label: 'Valeur du PEA', value: '14 285 €' },
          { label: 'Gagné', value: '485 €', tone: 'good' },
        ]}
        amount={{
          label: 'Montant',
          value: amount,
          onChange: setAmount,
          shortcut: {
            label: 'Tout retirer\u00a0: 14 285 €',
            onPress: () => setAmount('14285'),
          },
        }}
        day={{ label: 'Versé jusqu’au', value: day, onChange: setDay, today }}
        lists={[
          {
            label: 'Versé par',
            value: line,
            none: { value: 'none', hint: 'Action ou fonds' },
            onChange: setLine,
            choices: [
              {
                value: 'none',
                label: 'Sans préciser',
                icon: Building2,
                color: theme.muted,
              },
              {
                value: 'line',
                label: 'ETF Monde',
                icon: ChartLine,
                color: theme.chart1,
              },
            ],
          },
        ]}
        refusal={null}
        save={{
          disabled: parseAmountToCents(amount) === null,
          onSave: close,
        }}
      />
    </Sheet>
  )
}

import {
  parseThreshold,
  THRESHOLD_ERROR,
  THRESHOLD_LIMIT,
  thresholdToInput,
} from '@capi/shared/forecast'
import type { AmountSign } from '@capi/shared/amounts'
import { BellRing, Minus, Plus, ShoppingCart } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import { AmountField } from '#/add/AmountField'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { ACCOUNT_ICONS } from '#/lib/icons'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { Disc } from '#/ui/Disc'
import { RoundKey } from '#/ui/RoundKey'
import { SwitchRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import { setForecast } from './settings'
import type { ForecastSettings } from './settings'

/**
 * The low-balance threshold, typed unsigned with its « − » key for an
 * overdraft allowance (#326). Saved as it is typed, once it is an amount.
 */
export function Threshold({
  cents,
  onChange,
  title = 'Seuil d’alerte',
}: {
  cents: number
  onChange: (cents: number) => void
  title?: string
}) {
  const theme = useTheme()
  const [typed, setTyped] = useState(() => thresholdToInput(cents))
  const invalid =
    typed.amount !== '' && parseThreshold(typed.amount, typed.sign) === null
  const change = (amount: string, sign: AmountSign) => {
    setTyped({ amount, sign })
    const next = parseThreshold(amount, sign)
    if (next !== null && next !== cents) onChange(next)
  }
  const out = typed.sign === 'out'
  return (
    <Card style={{ paddingHorizontal: 16, paddingVertical: 12, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Disc icon={BellRing} color={theme.amber} />
        <T size={18} style={{ flex: 1 }}>
          {title}
        </T>
        <RoundKey
          label={
            out
              ? 'Seuil négatif, le passer en positif'
              : 'Seuil positif, le passer en négatif pour un découvert'
          }
          icon={out ? Minus : Plus}
          kind={out ? 'solid' : 'band'}
          onPress={() => {
            haptic.choice()
            change(typed.amount, out ? 'in' : 'out')
          }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AmountField
            label="Seuil d’alerte, en euros"
            value={typed.amount}
            onChange={(amount) => change(amount, typed.sign)}
            size={26}
            color={theme.foreground}
            maxCents={THRESHOLD_LIMIT}
          />
          <T
            size={26}
            weight={700}
            color={theme.muted}
            maxFontSizeMultiplier={1}
          >
            €
          </T>
        </View>
      </View>
      {invalid && (
        <T size={15.5} color={theme.destructive} accessibilityRole="alert">
          {THRESHOLD_ERROR}
        </T>
      )}
    </Card>
  )
}

/**
 * The forecast's « Réglages »: which accounts it projects (one stays on),
 * its threshold, and whether the usual day-to-day spending counts. A few
 * words per setting; each one applies at once to the page behind.
 */
export function SettingsPage({
  accounts,
  selectedIds,
  settings,
}: {
  /** The bank accounts a forecast can project. */
  accounts: AccountDto[]
  selectedIds: readonly string[]
  settings: ForecastSettings
}) {
  const theme = useTheme()
  const toggle = (id: string, on: boolean) => {
    const next = on
      ? [...selectedIds, id]
      : selectedIds.filter((selected) => selected !== id)
    if (next.length > 0) setForecast({ accountIds: next })
  }
  return (
    <>
      {accounts.length > 1 && (
        <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
          {accounts.map((account) => {
            const on = selectedIds.includes(account.id)
            const look = ACCOUNT_ICONS[account.type]
            return (
              <SwitchRow
                key={account.id}
                icon={look.icon}
                color={theme[look.tone]}
                label={account.name}
                value={on}
                disabled={on && selectedIds.length === 1}
                onChange={(value) => toggle(account.id, value)}
              />
            )
          })}
        </Card>
      )}
      <Threshold
        cents={settings.thresholdCents}
        onChange={(thresholdCents) => setForecast({ thresholdCents })}
      />
      <Card style={{ paddingHorizontal: 16, paddingVertical: 4 }}>
        <SwitchRow
          icon={ShoppingCart}
          color={theme.primary}
          label="Dépenses du quotidien"
          value={settings.includeVariable}
          onChange={(includeVariable) => setForecast({ includeVariable })}
        />
      </Card>
    </>
  )
}

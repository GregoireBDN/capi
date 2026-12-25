import {
  ArrowLeftRight,
  Coins,
  Landmark,
  Layers,
  PenLine,
  Power,
  TextSearch,
} from 'lucide-react-native'
import { View } from 'react-native'
import { amountText, priorityText } from '@capi/shared/rule-form'
import type { AccountDto } from '#/api/types.gen'
import { useTheme } from '#/lib/theme'
import { Card } from '#/ui/Card'
import { SwitchRow, ValueRow } from '#/ui/SettingRow'
import { T } from '#/ui/T'
import type { RuleEditor } from './use-rule-editor'

/** The settings of « Avancé » that open a page of their own. */
export const SETTING_TITLES = {
  merchant: 'Renommer',
  account: 'Compte',
  amount: 'Montant',
  destination: 'Vers le compte',
  matchType: 'Recherche',
  priority: 'Priorité',
} as const
export type RuleSetting = keyof typeof SETTING_TITLES

/** « Avancé » (#1254): one row a setting, its value beside it. */
export function Advanced({
  editor,
  accounts,
  onOpen,
}: {
  editor: RuleEditor
  accounts: readonly AccountDto[]
  onOpen: (setting: RuleSetting) => void
}) {
  const theme = useTheme()
  const { form, category, change } = editor
  const nameOf = (id: string) => accounts.find((own) => own.id === id)?.name
  return (
    <View style={{ gap: 10 }}>
      <T size={16} weight={600} color={theme.muted} accessibilityRole="header">
        Avancé
      </T>
      <Card style={{ paddingHorizontal: 14, paddingVertical: 6 }}>
        <ValueRow
          icon={PenLine}
          color={theme.chart2}
          label={SETTING_TITLES.merchant}
          value={form.merchant.trim() || 'Non'}
          onPress={() => onOpen('merchant')}
        />
        <ValueRow
          icon={Landmark}
          color={theme.chart1}
          label={SETTING_TITLES.account}
          value={nameOf(form.accountId) ?? 'Tous'}
          onPress={() => onOpen('account')}
        />
        <ValueRow
          icon={Coins}
          color={theme.chart3}
          label={SETTING_TITLES.amount}
          value={amountText(form)}
          onPress={() => onOpen('amount')}
        />
        {category?.kind === 'transfer' && (
          <ValueRow
            icon={ArrowLeftRight}
            color={theme.chart1}
            label={SETTING_TITLES.destination}
            value={nameOf(form.counterpartAccountId) ?? 'Aucun'}
            onPress={() => onOpen('destination')}
          />
        )}
        <ValueRow
          icon={TextSearch}
          color={theme.chart4}
          label={SETTING_TITLES.matchType}
          value={form.matchType === 'regex' ? 'Expression' : 'Mot'}
          onPress={() => onOpen('matchType')}
        />
        <ValueRow
          icon={Layers}
          color={theme.chart5}
          label={SETTING_TITLES.priority}
          value={priorityText(form.priority)}
          onPress={() => onOpen('priority')}
        />
        <SwitchRow
          icon={Power}
          color={theme.income}
          label="Active"
          value={form.enabled}
          onChange={(enabled) => change({ enabled })}
        />
      </Card>
    </View>
  )
}

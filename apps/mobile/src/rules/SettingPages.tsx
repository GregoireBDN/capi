import { Minus, PenLine, Plus } from 'lucide-react-native'
import { View } from 'react-native'
import { isTransactional } from '@capi/shared/manual-entry'
import {
  PRIORITY_MAX,
  PRIORITY_MIN,
  priorityText,
} from '@capi/shared/rule-form'
import type { RuleForm } from '@capi/shared/rule-form'
import { describeAmount } from '@capi/shared/rules'
import { AmountField } from '#/add/AmountField'
import type { AccountDto } from '#/api/types.gen'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { DetailPage } from '#/operations/DetailPage'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { ChoiceRows, ChoiceTiles } from '#/ui/Choices'
import { RoundKey } from '#/ui/RoundKey'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { SETTING_TITLES } from './Advanced'
import type { RuleSetting } from './Advanced'
import type { RuleEditor } from './use-rule-editor'

/** Largest amount a rule's condition takes (1 000 000 000 €). */
const RULE_MAX_AMOUNT_CENTS = 100_000_000_000
const MERCHANT_MAX = 255
/** No account: every account, or no destination. */
const NONE = ''

/**
 * The page of one setting of « Avancé », in the rule's own panel; a choice
 * in a list goes back by itself.
 */
export function SettingPage({
  setting,
  editor,
  accounts,
  onBack,
}: {
  setting: RuleSetting
  editor: RuleEditor
  accounts: readonly AccountDto[]
  onBack: () => void
}) {
  return (
    <DetailPage
      title={SETTING_TITLES[setting]}
      back="Retour à la règle"
      onBack={onBack}
    >
      <Setting
        setting={setting}
        editor={editor}
        accounts={accounts}
        onBack={onBack}
      />
    </DetailPage>
  )
}

function Setting({
  setting,
  editor,
  accounts,
  onBack,
}: {
  setting: RuleSetting
  editor: RuleEditor
  accounts: readonly AccountDto[]
  onBack: () => void
}) {
  const { form, change } = editor
  const pick = (patch: Partial<RuleForm>) => {
    change(patch)
    onBack()
  }
  switch (setting) {
    case 'merchant':
      return (
        <TextField
          icon={PenLine}
          label="Nom affiché"
          value={form.merchant}
          maxLength={MERCHANT_MAX}
          returnKeyType="done"
          onChange={(merchant) => change({ merchant })}
          onSubmitEditing={onBack}
        />
      )
    case 'account':
      return (
        <Accounts
          none="Tous les comptes"
          value={form.accountId}
          options={accounts.filter(
            (account) =>
              account.id === form.accountId ||
              (isTransactional(account) && !account.archivedAt),
          )}
          onPick={(accountId) => pick({ accountId })}
        />
      )
    case 'destination':
      return (
        <Accounts
          none="Aucun"
          value={form.counterpartAccountId}
          options={accounts.filter(
            (account) =>
              account.id === form.counterpartAccountId ||
              (!account.archivedAt && account.id !== form.accountId),
          )}
          onPick={(counterpartAccountId) => pick({ counterpartAccountId })}
        />
      )
    case 'matchType':
      return (
        <Card style={{ padding: 7 }}>
          <ChoiceRows
            value={form.matchType}
            onChange={(matchType) => pick({ matchType })}
            options={[
              {
                value: 'contains',
                label: 'Mot',
                note: 'Sans majuscules ni accents',
              },
              {
                value: 'regex',
                label: 'Expression',
                note: 'Régulière, ex. ^PRLV .*EDF',
              },
            ]}
          />
        </Card>
      )
    case 'priority':
      return <Priority editor={editor} />
    case 'amount':
      return <AmountCondition editor={editor} />
  }
}

function Accounts({
  none,
  value,
  options,
  onPick,
}: {
  none: string
  value: string
  options: readonly AccountDto[]
  onPick: (id: string) => void
}) {
  return (
    <Card style={{ padding: 7 }}>
      <ChoiceRows
        value={value}
        onChange={onPick}
        options={[
          { value: NONE, label: none },
          ...options.map((account) => ({
            value: account.id,
            label: account.name,
          })),
        ]}
      />
    </Card>
  )
}

/** The highest priority goes first; else the most precise rule. */
function Priority({ editor }: { editor: RuleEditor }) {
  const theme = useTheme()
  const { form, change } = editor
  const move = (by: number) => {
    haptic.choice()
    change({ priority: form.priority + by })
  }
  return (
    <>
      <Card
        style={{
          padding: 10,
          gap: 10,
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <RoundKey
          kind="band"
          label="Baisser la priorité"
          icon={Minus}
          disabled={form.priority <= PRIORITY_MIN}
          onPress={() => move(-1)}
        />
        <T
          size={22}
          weight={600}
          tabular
          accessibilityLiveRegion="polite"
          style={{ flex: 1, textAlign: 'center' }}
        >
          {priorityText(form.priority)}
        </T>
        <RoundKey
          kind="band"
          label="Monter la priorité"
          icon={Plus}
          disabled={form.priority >= PRIORITY_MAX}
          onPress={() => move(1)}
        />
      </Card>
      <T size={16} color={theme.muted} style={{ textAlign: 'center' }}>
        La plus haute passe d’abord ; sinon, la plus précise.
      </T>
    </>
  )
}

/** « De … à … », typed unsigned (#326), out of or into the account. */
function AmountCondition({ editor }: { editor: RuleEditor }) {
  const theme = useTheme()
  const { form, errors, change } = editor
  const bound = (label: string, key: 'minAmount' | 'maxAmount') => (
    <View
      style={{
        minHeight: 56,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <T size={18} style={{ flex: 1 }}>
        {label}
      </T>
      <AmountField
        label={label}
        value={form[key]}
        maxCents={RULE_MAX_AMOUNT_CENTS}
        size={20}
        color={theme.muted}
        onChange={(typed) => change({ [key]: typed, keptAmounts: null })}
      />
      <T size={18} color={theme.muted}>
        €
      </T>
    </View>
  )
  return (
    <>
      <ChoiceTiles
        options={[
          { value: 'out', label: 'Sortie' },
          { value: 'in', label: 'Entrée' },
        ]}
        value={form.amountSign}
        onChange={(amountSign) => change({ amountSign, keptAmounts: null })}
      />
      <Card style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
        {bound('Au moins', 'minAmount')}
        {bound('Au plus', 'maxAmount')}
      </Card>
      {errors.amount && (
        <T size={16} color={theme.destructive} accessibilityRole="alert">
          {errors.amount}
        </T>
      )}
      {form.keptAmounts && (
        <>
          <T size={16} color={theme.muted}>
            Aujourd’hui : {describeAmount(form.keptAmounts)}. Un montant tapé la
            remplace.
          </T>
          <Button
            kind="quiet"
            label="Retirer la condition"
            onPress={() => {
              haptic.key()
              change({ keptAmounts: null })
            }}
          />
        </>
      )}
    </>
  )
}

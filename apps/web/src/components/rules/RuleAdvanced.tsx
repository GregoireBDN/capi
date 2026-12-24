import {
  Button,
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  Input,
  OptionRow,
  SegmentedControl,
  SegmentedControlItem,
  SETTING_GROUP_CLASS,
  SettingRow,
  SettingSwitchRow,
} from '@capi/ui'
import {
  ArrowLeftRightIcon,
  CoinsIcon,
  LandmarkIcon,
  LayersIcon,
  MinusIcon,
  PenLineIcon,
  PlusIcon,
  PowerIcon,
  TextSearchIcon,
} from 'lucide-react'
import { useId } from 'react'
import type { ReactNode } from 'react'
import type { AccountDto } from '#/api/types.gen'
import { AmountField } from '#/components/amount'
import type { AmountSign } from '@capi/shared/amounts'
import { SectionTitle } from '#/components/shared'
import { isTransactional } from '@capi/shared/manual-entry'
import { describeAmount } from './describe'
import { conditionsFromForm } from './rule-form'
import type { RuleForm } from './rule-form'
import type { RuleEditor } from './use-rule-editor'

/** Largest amount a rule's condition takes (1 000 000 000 €). */
const RULE_MAX_AMOUNT_CENTS = 100_000_000_000
const MERCHANT_MAX = 255
/** Bounds of `priority` (API). */
const PRIORITY_MIN = -1000
export const PRIORITY_MAX = 1000

/** The settings of « Avancé » that open a screen of their own. */
export const SETTING_TITLES = {
  merchant: 'Renommer',
  account: 'Compte',
  amount: 'Montant',
  destination: 'Vers le compte',
  matchType: 'Recherche',
  priority: 'Priorité',
} as const
export type RuleSetting = keyof typeof SETTING_TITLES

function priorityText(priority: number): string {
  if (priority === 0) return 'Normale'
  return priority > 0 ? `+${priority}` : String(priority)
}

function amountText(form: RuleForm): string {
  const read = conditionsFromForm({ ...form, labelPattern: '-' })
  if ('errors' in read) return 'À corriger'
  return describeAmount(read.conditions) ?? 'Tous'
}

/** « Avancé » (#1254): one row a setting, its value beside it. */
export function RuleAdvanced({
  editor,
  accounts,
  onOpen,
}: {
  editor: RuleEditor
  accounts: readonly AccountDto[]
  onOpen: (setting: RuleSetting) => void
}) {
  const { form, category, change } = editor
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name
  return (
    <section aria-labelledby="rule-advanced">
      <SectionTitle level={3} id="rule-advanced" title="Avancé" />
      <div className={SETTING_GROUP_CLASS}>
        <SettingRow
          icon={PenLineIcon}
          color="var(--chart-2)"
          label={SETTING_TITLES.merchant}
          value={form.merchant.trim() || 'Non'}
          onClick={() => onOpen('merchant')}
        />
        <SettingRow
          icon={LandmarkIcon}
          label={SETTING_TITLES.account}
          value={nameOf(form.accountId) ?? 'Tous'}
          onClick={() => onOpen('account')}
        />
        <SettingRow
          icon={CoinsIcon}
          color="var(--chart-3)"
          label={SETTING_TITLES.amount}
          value={amountText(form)}
          onClick={() => onOpen('amount')}
        />
        {category?.kind === 'transfer' && (
          <SettingRow
            icon={ArrowLeftRightIcon}
            label={SETTING_TITLES.destination}
            value={nameOf(form.counterpartAccountId) ?? 'Aucun'}
            onClick={() => onOpen('destination')}
          />
        )}
        <SettingRow
          icon={TextSearchIcon}
          color="var(--chart-4)"
          label={SETTING_TITLES.matchType}
          value={form.matchType === 'regex' ? 'Expression' : 'Mot'}
          onClick={() => onOpen('matchType')}
        />
        <SettingRow
          icon={LayersIcon}
          color="var(--chart-5)"
          label={SETTING_TITLES.priority}
          value={priorityText(form.priority)}
          onClick={() => onOpen('priority')}
        />
        <SettingSwitchRow
          icon={PowerIcon}
          color="var(--chart-income)"
          label="Active"
          checked={form.enabled}
          onCheckedChange={(enabled) => change({ enabled })}
        />
      </div>
    </section>
  )
}

/** The screen of one setting; a choice in a list goes back by itself. */
export function RuleSettingScreen({
  setting,
  editor,
  accounts,
  onDone,
}: {
  setting: RuleSetting
  editor: RuleEditor
  accounts: readonly AccountDto[]
  onDone: () => void
}) {
  const { form, change } = editor
  const pick = (patch: Partial<RuleForm>) => {
    change(patch)
    onDone()
  }
  switch (setting) {
    case 'merchant':
      return (
        <Input
          aria-label="Nom affiché"
          placeholder="Nom affiché"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={MERCHANT_MAX}
          value={form.merchant}
          onChange={(event) => change({ merchant: event.target.value })}
        />
      )
    case 'account':
      return (
        <Choices
          label={SETTING_TITLES.account}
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
        <Choices
          label={SETTING_TITLES.destination}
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
        <ChoiceCard label={SETTING_TITLES.matchType}>
          <OptionRow
            tone="tint"
            label="Mot"
            detail="Sans majuscules, accents ni ponctuation"
            selected={form.matchType === 'contains'}
            onClick={() => pick({ matchType: 'contains' })}
          />
          <OptionRow
            tone="tint"
            label="Expression"
            detail="Expression régulière, ex. ^PRLV .*EDF"
            selected={form.matchType === 'regex'}
            onClick={() => pick({ matchType: 'regex' })}
          />
        </ChoiceCard>
      )
    case 'priority':
      return <PriorityField editor={editor} />
    case 'amount':
      return <AmountCondition editor={editor} />
  }
}

function ChoiceCard({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="card-surface rounded-card space-y-1 py-1.5"
    >
      {children}
    </div>
  )
}

function Choices({
  label,
  none,
  value,
  options,
  onPick,
}: {
  label: string
  none: string
  value: string
  options: readonly AccountDto[]
  onPick: (id: string) => void
}) {
  return (
    <ChoiceCard label={label}>
      <OptionRow
        tone="tint"
        label={none}
        selected={value === ''}
        onClick={() => onPick('')}
      />
      {options.map((account) => (
        <OptionRow
          key={account.id}
          tone="tint"
          label={account.name}
          selected={value === account.id}
          onClick={() => onPick(account.id)}
        />
      ))}
    </ChoiceCard>
  )
}

function PriorityField({ editor }: { editor: RuleEditor }) {
  const { form, change } = editor
  return (
    <div className="card-surface rounded-card space-y-3 p-3">
      <div
        role="group"
        aria-label="Priorité"
        className="flex items-center gap-2"
      >
        <Button
          type="button"
          variant="secondary"
          outline
          iconOnly
          aria-label="Baisser la priorité"
          disabled={form.priority <= PRIORITY_MIN}
          onClick={() => change({ priority: form.priority - 1 })}
        >
          <MinusIcon />
        </Button>
        <output
          aria-live="polite"
          className="min-w-[4rem] flex-1 text-center text-sm tabular-nums"
        >
          {priorityText(form.priority)}
        </output>
        <Button
          type="button"
          variant="secondary"
          outline
          iconOnly
          aria-label="Monter la priorité"
          disabled={form.priority >= PRIORITY_MAX}
          onClick={() => change({ priority: form.priority + 1 })}
        >
          <PlusIcon />
        </Button>
      </div>
      <FieldDescription>
        La plus haute passe d’abord ; sinon, la plus précise.
      </FieldDescription>
    </div>
  )
}

function AmountCondition({ editor }: { editor: RuleEditor }) {
  const id = useId()
  const { form, errors, change } = editor
  return (
    <div className="card-surface rounded-card p-3">
      <Field data-invalid={errors.amount ? true : undefined}>
        <SegmentedControl
          fullWidth
          aria-label="Sens"
          value={form.amountSign}
          onValueChange={(amountSign: AmountSign) =>
            change({ amountSign, keptAmounts: null })
          }
        >
          <SegmentedControlItem value="out">Sortie</SegmentedControlItem>
          <SegmentedControlItem value="in">Entrée</SegmentedControlItem>
        </SegmentedControl>
        {/* One field per row (#326 feedback): wide enough on phones. */}
        <div className="mt-2 space-y-3">
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor={`${id}-min`}
              className="text-muted-foreground font-normal"
            >
              Au moins
            </FieldLabel>
            <AmountField
              id={`${id}-min`}
              placeholder="Pas de minimum"
              maxCents={RULE_MAX_AMOUNT_CENTS}
              value={form.minAmount}
              aria-invalid={errors.amount ? true : undefined}
              onValueChange={(minAmount) =>
                change({ minAmount, keptAmounts: null })
              }
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel
              htmlFor={`${id}-max`}
              className="text-muted-foreground font-normal"
            >
              Au plus
            </FieldLabel>
            <AmountField
              id={`${id}-max`}
              placeholder="Pas de maximum"
              maxCents={RULE_MAX_AMOUNT_CENTS}
              value={form.maxAmount}
              aria-invalid={errors.amount ? true : undefined}
              onValueChange={(maxAmount) =>
                change({ maxAmount, keptAmounts: null })
              }
            />
          </div>
        </div>
        {form.keptAmounts ? (
          <div className="space-y-2">
            <FieldDescription>
              Condition actuelle : {describeAmount(form.keptAmounts)}. Saisissez
              un montant pour la remplacer.
            </FieldDescription>
            <Button
              type="button"
              size="sm"
              outline
              variant="secondary"
              onClick={() => change({ keptAmounts: null })}
            >
              Retirer la condition de montant
            </Button>
          </div>
        ) : (
          <FieldDescription>
            {form.amountSign === 'out'
              ? 'Montant débité, bornes comprises.'
              : 'Montant crédité, bornes comprises.'}
          </FieldDescription>
        )}
        {errors.amount && <FieldError>{errors.amount}</FieldError>}
      </Field>
    </div>
  )
}

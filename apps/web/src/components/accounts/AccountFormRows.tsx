import {
  DateField,
  SETTING_GROUP_CLASS,
  SettingRow,
  SettingSwitchRow,
} from '@capi/ui'
import {
  CalendarIcon,
  FileTextIcon,
  ShapesIcon,
  TrendingUpIcon,
  WalletIcon,
} from 'lucide-react'
import { LARGE_AMOUNT_CENTS, useSignedText } from '#/components/amount'
import {
  BARE_DATE,
  BareAmountField,
  FieldLine,
  WHOLE_VALUE,
} from '#/components/sheets'
import {
  isGiftCardType,
  optionOf,
  startsWithBalance,
  startsWithValue,
  takesFollow,
} from './account-form'
import type { FormErrors, FormValues } from './account-form'

/** A gift card holds at most 10 000 € (an amount typo guard). */
const GIFT_CARD_MAX_CENTS = 1_000_000

interface RowsProps {
  id: string
  values: FormValues
  shown: FormErrors
  set: (patch: Partial<FormValues>) => void
  today: string
}

const TODAY_BALANCE = 'Solde aujourd’hui'

/** What a new account of this type starts with; null: nothing to type. */
function startLabel(values: FormValues): string | null {
  if (takesFollow(values.type) || startsWithBalance(values.type))
    return TODAY_BALANCE
  if (isGiftCardType(values.type)) return 'Montant'
  if (startsWithValue(values.type)) return 'Valeur'
  return null
}

/**
 * The first balance, value or amount. An imported account's comes from its
 * statements: the row says so and stays, so the panel keeps its height when
 * « Importer ses relevés » is switched.
 */
function StartRow({ id, values, shown, set }: RowsProps) {
  const signed = useSignedText(values.value, (value) => set({ value }))
  const label = startLabel(values)
  if (!label) return null
  const fieldId = `${id}-value`
  const followed = takesFollow(values.type)
  const imported = followed && values.follow === 'imports'
  return (
    <FieldLine
      icon={WalletIcon}
      color="var(--chart-6)"
      label={label}
      htmlFor={fieldId}
      error={shown.value}
      // The longest label: its field goes under it on a small phone.
      stacks={label === TODAY_BALANCE}
    >
      {imported ? (
        <output
          id={fieldId}
          className="text-muted-foreground flex h-[44px] items-center justify-end px-1 max-[359px]:justify-start max-[359px]:px-0"
        >
          Des relevés
        </output>
      ) : (
        <BareAmountField
          id={fieldId}
          maxCents={
            isGiftCardType(values.type)
              ? GIFT_CARD_MAX_CENTS
              : LARGE_AMOUNT_CENTS
          }
          aria-invalid={shown.value !== undefined}
          // An overdraft: only a « Solde seul » balance goes below zero.
          {...(followed
            ? signed
            : {
                value: values.value,
                onValueChange: (value: string) => set({ value }),
              })}
        />
      )}
    </FieldLine>
  )
}

/** An investment's first value: its day, and what was invested so far. */
function InvestmentRows({ id, values, shown, set, today }: RowsProps) {
  const invested = useSignedText(values.contributions, (contributions) =>
    set({ contributions }),
  )
  return (
    <>
      <FieldLine
        icon={CalendarIcon}
        color="var(--chart-1)"
        label="Date"
        htmlFor={`${id}-date`}
        error={shown.date}
      >
        <DateField
          id={`${id}-date`}
          title="À la date du"
          max={today}
          value={values.date}
          aria-invalid={shown.date !== undefined}
          onChange={(date) => set({ date })}
          className={BARE_DATE}
        />
      </FieldLine>
      <FieldLine
        icon={TrendingUpIcon}
        color="var(--chart-7)"
        label="Investi"
        htmlFor={`${id}-contributions`}
        error={shown.contributions}
      >
        <BareAmountField
          id={`${id}-contributions`}
          maxCents={LARGE_AMOUNT_CENTS}
          aria-invalid={shown.contributions !== undefined}
          {...invested}
        />
      </FieldLine>
    </>
  )
}

/**
 * The white card under the account's own (#1276): its type and what it
 * starts with when it is created, how it is followed, a gift card's last day.
 */
export function AccountFormRows({
  creating,
  onType,
  ...props
}: RowsProps & { creating: boolean; onType: () => void }) {
  const { id, values, shown, set, today } = props
  const giftCard = isGiftCardType(values.type)
  const followed = takesFollow(values.type)
  if (!creating && !giftCard && !followed) return null
  return (
    <div className={SETTING_GROUP_CLASS}>
      {creating && (
        <SettingRow
          className={WHOLE_VALUE}
          icon={ShapesIcon}
          color="var(--chart-7)"
          label="Type"
          value={optionOf(values.type).label}
          onClick={onType}
        />
      )}
      {followed && (
        <SettingSwitchRow
          icon={FileTextIcon}
          color="var(--chart-1)"
          label="Importer ses relevés"
          checked={values.follow === 'imports'}
          onCheckedChange={(imports) =>
            set({ follow: imports ? 'imports' : 'balance' })
          }
        />
      )}
      {creating && <StartRow {...props} />}
      {creating && startsWithValue(values.type) && (
        <InvestmentRows {...props} />
      )}
      {giftCard && (
        <FieldLine
          icon={CalendarIcon}
          color="var(--chart-2)"
          label="Expire le"
          htmlFor={`${id}-expires`}
          error={shown.expiresOn}
        >
          <DateField
            id={`${id}-expires`}
            title="Expire le"
            min={today}
            clearable
            value={values.expiresOn}
            aria-invalid={shown.expiresOn !== undefined}
            onChange={(expiresOn) => set({ expiresOn })}
            className={BARE_DATE}
          />
        </FieldLine>
      )}
    </div>
  )
}

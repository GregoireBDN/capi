import { DateField, SETTING_GROUP_CLASS, SettingSwitchRow } from '@capi/ui'
import { CalendarIcon, FileTextIcon, TrendingUpIcon } from 'lucide-react'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import { useSignedText } from '#/components/amount'
import { BARE_DATE, BareAmountField, FieldLine } from '#/components/sheets'
import {
  isGiftCardType,
  startsWithValue,
  takesFollow,
} from '@capi/shared/account-form'
import type { FormErrors, FormValues } from './account-form'

interface RowsProps {
  id: string
  values: FormValues
  shown: FormErrors
  set: (patch: Partial<FormValues>) => void
  today: string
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
 * The white card under the account's own (#1276): how it is followed, a new
 * investment's day and invested amount, a gift card's last day.
 */
export function AccountFormRows({
  creating,
  ...props
}: RowsProps & { creating: boolean }) {
  const { id, values, shown, set, today } = props
  const giftCard = isGiftCardType(values.type)
  const followed = takesFollow(values.type)
  const invested = creating && startsWithValue(values.type)
  if (!giftCard && !followed && !invested) return null
  return (
    <div className={SETTING_GROUP_CLASS}>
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
      {invested && <InvestmentRows {...props} />}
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

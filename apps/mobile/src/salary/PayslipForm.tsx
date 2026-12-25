import {
  currentDay,
  currentMonth,
  formatMonth,
  shiftMonth,
} from '@capi/shared/calendar'
import {
  EMPLOYER_MAX,
  PAYSLIP_AMOUNTS,
  payslipErrors,
} from '@capi/shared/payslip-form'
import type { PayslipDraft } from '@capi/shared/payslip-form'
import {
  Building2,
  CalendarCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native'
import { DayRow } from '#/accounts/editor/DayRow'
import { UnitField } from '#/cars/Fields'
import { haptic } from '#/lib/haptics'
import { useTheme } from '#/lib/theme'
import { Refusal } from '#/settle/Parts'
import { Card } from '#/ui/Card'
import { RoundKey } from '#/ui/RoundKey'
import { SettingRow, TextRow } from '#/ui/SettingRow'
import { T, TIGHT_TEXT } from '#/ui/T'

const AMOUNT_MAX = 12

/** ‹ Novembre 2026 ›: the month a payslip pays, this one at the latest. */
function MonthLine({
  month,
  onChange,
}: {
  month: string
  onChange: (month: string) => void
}) {
  const theme = useTheme()
  const turn = (by: number) => {
    haptic.key()
    onChange(shiftMonth(month, by))
  }
  return (
    <SettingRow icon={CalendarDays} color={theme.primary}>
      <T
        size={18}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={TIGHT_TEXT}
        accessibilityLabel={`Mois, ${formatMonth(month)}`}
        style={{ flex: 1 }}
      >
        {formatMonth(month)}
      </T>
      <RoundKey
        kind="band"
        label="Mois précédent"
        icon={ChevronLeft}
        onPress={() => turn(-1)}
      />
      <RoundKey
        kind="band"
        label="Mois suivant"
        icon={ChevronRight}
        disabled={month >= currentMonth()}
        onPress={() => turn(1)}
      />
    </SettingRow>
  )
}

/**
 * A payslip's fields (#791): its month, the day it was paid, the employer,
 * then the five figures. `tried`: what is wrong is said, in red.
 */
export function PayslipForm({
  draft,
  tried,
  onChange,
}: {
  draft: PayslipDraft
  /** « Vérifier » or « Enregistrer » was tapped once. */
  tried: boolean
  onChange: (change: Partial<PayslipDraft>) => void
}) {
  const theme = useTheme()
  const errors = payslipErrors(draft)
  const first = Object.values(errors).find((error) => error !== null) ?? null
  return (
    <>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        <MonthLine
          month={draft.payMonth}
          onChange={(payMonth) => onChange({ payMonth })}
        />
        <DayRow
          icon={CalendarCheck}
          color={theme.income}
          label="Payé le"
          value={draft.paidOn}
          none="Choisir"
          today={currentDay()}
          onChange={(paidOn) => onChange({ paidOn })}
        />
        <TextRow
          icon={Building2}
          color={theme.muted}
          label="Employeur"
          value={draft.employer}
          maxLength={EMPLOYER_MAX}
          onChange={(employer) => onChange({ employer })}
        />
      </Card>
      <Card style={{ paddingVertical: 4, paddingHorizontal: 14 }}>
        {PAYSLIP_AMOUNTS.map(([key, label]) => (
          <UnitField
            key={key}
            label={label}
            unit="€"
            placeholder="0"
            maxLength={AMOUNT_MAX}
            value={draft.amounts[key]}
            wrong={tried && errors[key] !== null}
            onChange={(typed) =>
              onChange({ amounts: { ...draft.amounts, [key]: typed } })
            }
          />
        ))}
      </Card>
      <Refusal error={tried ? first : null} />
    </>
  )
}

import { DateField, Input } from '@capi/ui'
import {
  BanknoteIcon,
  BuildingIcon,
  CalendarCheckIcon,
  CalendarIcon,
  LandmarkIcon,
  ReceiptTextIcon,
  ShieldIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { PAYSLIP_AMOUNTS } from '@capi/shared/payslip-form'
import type {
  PayslipAmountKey,
  PayslipDraft,
  PayslipErrors,
} from '@capi/shared/payslip-form'
import { BARE_DATE, BareAmountField, FieldLine } from '#/components/sheets'

const BARE_TEXT =
  'h-[44px] w-full rounded-lg border-0 bg-transparent! bg-none! px-1 text-right text-[16px] shadow-none! md:text-[16px]'

/** Each figure's disc, in the cascade's colours. */
const LOOK: Record<PayslipAmountKey, { icon: LucideIcon; color: string }> = {
  gross: { icon: WalletIcon, color: 'var(--chart-target)' },
  beforeTax: { icon: ShieldIcon, color: 'var(--chart-1)' },
  tax: { icon: LandmarkIcon, color: 'var(--warning)' },
  paid: { icon: BanknoteIcon, color: 'var(--chart-income)' },
  taxable: { icon: ReceiptTextIcon, color: 'var(--chart-5)' },
}

/**
 * A payslip's fields as rows in two cards (#1284): when and who, then the
 * five figures from the gross down. An error shows under its row once
 * « Vérifier » was tried.
 */
export function PayslipFields({
  id,
  draft,
  errors,
  tried,
  onChange,
}: {
  id: string
  draft: PayslipDraft
  errors: PayslipErrors
  tried: boolean
  onChange: (change: Partial<PayslipDraft>) => void
}) {
  const shown = (key: keyof PayslipErrors) =>
    (tried && errors[key]) || undefined
  return (
    <>
      <div className="card-surface rounded-card py-1">
        <FieldLine
          icon={CalendarIcon}
          color="var(--primary)"
          label="Mois"
          htmlFor={`${id}-month`}
          error={shown('payMonth')}
        >
          <Input
            id={`${id}-month`}
            type="month"
            value={draft.payMonth}
            className={BARE_TEXT}
            onChange={(event) => onChange({ payMonth: event.target.value })}
          />
        </FieldLine>
        <FieldLine
          icon={CalendarCheckIcon}
          color="var(--chart-income)"
          label="Payé le"
          htmlFor={`${id}-paid-on`}
          error={shown('paidOn')}
        >
          <DateField
            id={`${id}-paid-on`}
            title="Payé le"
            value={draft.paidOn}
            className={BARE_DATE}
            onChange={(paidOn) => onChange({ paidOn })}
          />
        </FieldLine>
        <FieldLine
          icon={BuildingIcon}
          color="var(--muted-foreground)"
          label="Employeur"
          htmlFor={`${id}-employer`}
          error={shown('employer')}
        >
          <Input
            id={`${id}-employer`}
            value={draft.employer}
            maxLength={80}
            autoComplete="organization"
            className={BARE_TEXT}
            onChange={(event) => onChange({ employer: event.target.value })}
          />
        </FieldLine>
      </div>
      <div className="card-surface rounded-card py-1">
        {PAYSLIP_AMOUNTS.map(([key, label]) => (
          <FieldLine
            key={key}
            {...LOOK[key]}
            label={label}
            htmlFor={`${id}-${key}`}
            error={shown(key)}
          >
            <BareAmountField
              id={`${id}-${key}`}
              value={draft.amounts[key]}
              onValueChange={(typed) =>
                onChange({ amounts: { ...draft.amounts, [key]: typed } })
              }
            />
          </FieldLine>
        ))}
      </div>
    </>
  )
}

import { SegmentedControl, SegmentedControlItem } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type {
  NotificationKindSettingDto,
  UpdateNotificationKindDto,
} from '#/api/types.gen'
import { AmountField } from '#/components/amount/AmountField'
import type { AmountSign } from '#/components/amount/signed-amount'
import {
  parseThreshold,
  THRESHOLD_LIMIT,
  thresholdToInput,
} from '#/components/forecast/threshold'
import { budgetMonthQuery } from '#/components/budget/queries'
import { accountsQuery, categoriesQuery, isBankAccount } from '#/lib/queries'

/** « Budget presque atteint »'s thresholds, in percent (#725). */
const THRESHOLD_PERCENTS = [70, 80, 90] as const
/** The delays each kind offers, in days (#725). */
const DELAY_DAYS: Partial<Record<string, readonly number[]>> = {
  envelope_due: [7, 15, 30],
  expected_not_arrived: [3, 5, 10],
}
const DELAY_LABEL: Record<string, string> = {
  envelope_due: 'Combien de jours avant',
  expected_not_arrived: 'Après combien de jours de relevé',
}

function Label({ children }: { children: string }) {
  return (
    <h3 className="text-muted-foreground mx-1 mb-2 text-xs font-semibold">
      {children}
    </h3>
  )
}

/**
 * A #725 notification's own options in its sheet: « Budget presque
 * atteint »'s threshold and categories, « Fin de mois sous le seuil »'s
 * threshold and accounts, an envelope's or a « Prévu »'s delay. Each change
 * is saved at once, like the rest of the sheet.
 */
export function KindOptions({
  setting,
  onChange,
}: {
  setting: NotificationKindSettingDto
  onChange: (next: Partial<UpdateNotificationKindDto>) => void
}) {
  const delays = DELAY_DAYS[setting.kind]
  return (
    <>
      {setting.thresholdPercent !== null && (
        <div>
          <Label>À partir de</Label>
          <SegmentedControl<string>
            aria-label="À partir de"
            fullWidth
            unit="%"
            value={String(setting.thresholdPercent)}
            onValueChange={(value) =>
              onChange({
                thresholdPercent: THRESHOLD_PERCENTS.find(
                  (percent) => String(percent) === value,
                ),
              })
            }
          >
            {THRESHOLD_PERCENTS.map((percent) => (
              <SegmentedControlItem
                key={percent}
                value={String(percent)}
                aria-label={`${percent} %`}
                figure
              >
                {percent}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      )}

      {setting.thresholdCents !== null && (
        <ThresholdField
          cents={setting.thresholdCents}
          onChange={(thresholdCents) => onChange({ thresholdCents })}
        />
      )}

      {setting.delayDays !== null && delays && (
        <div>
          <Label>{DELAY_LABEL[setting.kind] ?? 'Délai'}</Label>
          <SegmentedControl<string>
            aria-label="Délai"
            fullWidth
            unit="jours"
            value={String(setting.delayDays)}
            onValueChange={(value) =>
              onChange({
                delayDays: delays.find((days) => String(days) === value) as
                  | UpdateNotificationKindDto['delayDays']
                  | undefined,
              })
            }
          >
            {delays.map((days) => (
              <SegmentedControlItem
                key={days}
                value={String(days)}
                aria-label={`${days} jours`}
                figure
              >
                {days}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      )}

      {setting.scope !== null && (
        <ScopePicker
          scope={setting.scope}
          chosen={setting.scopeIds}
          onChange={(scopeIds) => onChange({ scopeIds })}
        />
      )}
    </>
  )
}

/** « Fin de mois sous le seuil »'s threshold: « − » for an overdraft. */
function ThresholdField({
  cents,
  onChange,
}: {
  cents: number
  onChange: (cents: number) => void
}) {
  const [text, setText] = useState(() => thresholdToInput(cents).amount)
  const [sign, setSign] = useState<AmountSign>(
    () => thresholdToInput(cents).sign,
  )
  useEffect(() => {
    const shown = thresholdToInput(cents)
    setText(shown.amount)
    setSign(shown.sign)
  }, [cents])

  function commit(withSign: AmountSign = sign) {
    const next = parseThreshold(text, withSign)
    if (next === null) {
      const shown = thresholdToInput(cents)
      setText(shown.amount)
      setSign(shown.sign)
    } else if (next !== cents) onChange(next)
  }

  return (
    <div>
      <Label>Quand le solde prévu passe sous</Label>
      <AmountField
        aria-label="Seuil"
        maxCents={THRESHOLD_LIMIT}
        value={text}
        onValueChange={(typed, typedSign) => {
          setText(typed)
          if (typedSign) setSign(typedSign)
        }}
        sign={sign}
        onSignChange={(next) => {
          setSign(next)
          if (parseThreshold(text, next) !== null) commit(next)
        }}
        onBlur={() => commit()}
      />
    </div>
  )
}

/**
 * The budget lines' categories or the accounts (checking and savings) a
 * notice watches: « Toutes » / « Tous » when none is chosen.
 */
function ScopePicker({
  scope,
  chosen,
  onChange,
}: {
  scope: 'categories' | 'accounts'
  chosen: readonly string[]
  onChange: (ids: string[]) => void
}) {
  const budget = useQuery({
    ...budgetMonthQuery(),
    enabled: scope === 'categories',
  })
  const categories = useQuery({
    ...categoriesQuery,
    enabled: scope === 'categories',
  })
  const accounts = useQuery({ ...accountsQuery, enabled: scope === 'accounts' })
  // The budget lines (what the notice watches), then any category chosen
  // earlier that has no line this month.
  const lines = (budget.data?.items ?? []).map((item) => ({
    id: item.categoryId,
    name: item.name,
  }))
  const options =
    scope === 'categories'
      ? [
          ...lines,
          ...(categories.data ?? [])
            .filter(
              (c) => chosen.includes(c.id) && !lines.some((l) => l.id === c.id),
            )
            .map((c) => ({ id: c.id, name: c.name })),
        ]
      : (accounts.data ?? [])
          .filter((a) => isBankAccount(a) && a.archivedAt === null)
          .map((a) => ({ id: a.id, name: a.name }))
  if (options.length === 0) return null
  const all = chosen.length === 0
  const toggle = (id: string) =>
    onChange(
      chosen.includes(id)
        ? chosen.filter((chosenId) => chosenId !== id)
        : [...chosen, id],
    )
  const pill = (on: boolean) =>
    cn(
      'focus-visible:ring-ring/50 flex min-h-11 items-center rounded-full px-4 text-sm font-medium outline-none focus-visible:ring-[3px]',
      on ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
    )
  return (
    <div>
      <Label>{scope === 'categories' ? 'Catégories' : 'Comptes'}</Label>
      <div
        role="group"
        aria-label={scope === 'categories' ? 'Catégories' : 'Comptes'}
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          aria-pressed={all}
          onClick={() => onChange([])}
          className={pill(all)}
        >
          {scope === 'categories' ? 'Toutes' : 'Tous'}
        </button>
        {options.map((option) => {
          const on = chosen.includes(option.id)
          return (
            <button
              key={option.id}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(option.id)}
              className={pill(on)}
            >
              <span className="max-w-48 truncate">{option.name}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

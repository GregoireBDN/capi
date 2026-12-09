import { Slider } from '@capi/ui'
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
import { DelayChoice } from './DelayChoice'
import { accountsQuery, categoriesQuery, isBankAccount } from '#/lib/queries'

/** « Budget presque atteint »'s threshold, in percent (#725, #910). */
const PERCENT_MIN = 50
const PERCENT_MAX = 95
const PERCENT_STEP = 5
/** The delays each kind offers, in days (#725, #909). */
const DELAY_DAYS: Partial<Record<string, readonly number[]>> = {
  envelope_due: [3, 7, 15, 30, 60],
  expected_not_arrived: [1, 3, 5, 7, 10],
}
const DELAY_LABEL: Record<string, string> = {
  envelope_due: 'Prévenir avant',
  expected_not_arrived: 'Pas arrivé après',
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
        <PercentSlider
          percent={setting.thresholdPercent}
          onChange={(thresholdPercent) =>
            onChange({
              thresholdPercent:
                thresholdPercent as UpdateNotificationKindDto['thresholdPercent'],
            })
          }
        />
      )}

      {setting.thresholdCents !== null && (
        <ThresholdField
          cents={setting.thresholdCents}
          onChange={(thresholdCents) => onChange({ thresholdCents })}
        />
      )}

      {setting.delayDays !== null && delays && (
        <DelayChoice
          label={DELAY_LABEL[setting.kind] ?? 'Délai'}
          choices={delays}
          value={setting.delayDays}
          onChange={(delayDays) =>
            onChange({
              delayDays: delayDays as UpdateNotificationKindDto['delayDays'],
            })
          }
        />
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

/**
 * « Budget presque atteint »'s threshold (#910, « 3 · Épais ambre »): a
 * thick amber slider, the figure big beside its label, 50 % and 95 % at its
 * ends. Shown while dragging, saved once let go.
 */
function PercentSlider({
  percent,
  onChange,
}: {
  percent: number
  onChange: (percent: number) => void
}) {
  const [shown, setShown] = useState(percent)
  useEffect(() => setShown(percent), [percent])
  return (
    <div>
      <div className="mx-1 mb-1 flex items-end justify-between gap-3">
        <h3 className="text-muted-foreground text-xs font-semibold">
          Prévenir à
        </h3>
        <span
          aria-hidden
          className="text-2xl leading-none font-semibold tabular-nums"
        >
          {shown}
          <span className="text-muted-foreground ml-1 text-base font-medium">
            %
          </span>
        </span>
      </div>
      <div className="flex h-11 items-center px-3.5">
        <Slider
          size="large"
          rangeClassName="bg-chart-4"
          min={PERCENT_MIN}
          max={PERCENT_MAX}
          step={PERCENT_STEP}
          value={[shown]}
          onValueChange={([next]) => setShown(next)}
          onValueCommit={([next]) => {
            if (next !== percent) onChange(next)
          }}
          thumbProps={{
            'aria-label': 'Prévenir à',
            'aria-valuetext': `${shown} %`,
          }}
        />
      </div>
      <div
        aria-hidden
        className="text-muted-foreground flex justify-between text-xs"
      >
        <span>{PERCENT_MIN} %</span>
        <span>{PERCENT_MAX} %</span>
      </div>
    </div>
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

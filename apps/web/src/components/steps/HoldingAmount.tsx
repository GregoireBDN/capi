import { typedQuantity } from '@capi/shared/holding'
import { Button, FieldError } from '@capi/ui'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { StepTitle } from './parts'

/** The figure and its unit, as large as their line allows, in px. */
const sizeOf = (shown: string) =>
  `clamp(24px, ${Math.round(330 / shown.length)}px, 74px)`

/**
 * « Combien tu en as ? » (#1955, the owner's « Un par un », 2027-01-01):
 * one big figure on a white card, for a share, a fund or a coin chosen just
 * before. Its badge straddles the top of the card; `children` are the rows
 * under the figure (`HoldingRow`): what one is worth, and all of them.
 */
export function HoldingAmount({
  title = 'Combien tu en as\u00a0?',
  badge,
  name,
  unit,
  value,
  onChange,
  children,
  addLabel = 'Ajouter',
  onAdd,
  onBack,
  onRemove,
  disabled = false,
  busy = false,
  failure,
  keys = true,
}: {
  /** Null in a panel, which names itself. */
  title?: string | null
  /** What is counted, in a disc of 76px. */
  badge: ReactNode
  name: string
  /** « titres », « BTC ». */
  unit: string
  /** The quantity as typed. */
  value: string
  onChange: (value: string) => void
  children?: ReactNode
  addLabel?: string
  onAdd: () => void
  /** Left out in a panel, whose way back is at its top. */
  onBack?: () => void
  /** Takes it off the list; left out while it is not on it. */
  onRemove?: () => void
  /** Nothing to add yet. */
  disabled?: boolean
  busy?: boolean
  /** What went wrong, in a few words. */
  failure?: string | null
  /** False in a panel, whose own foot has them. */
  keys?: boolean
}) {
  const id = useId()
  const shown = value || '0'
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled && !busy) onAdd()
      }}
    >
      {title && <StepTitle title={title} />}
      <div className="card-surface rounded-card relative mt-[38px] px-5 pt-[52px] pb-4">
        <div className="bg-card absolute -top-[43px] left-1/2 grid size-[86px] -translate-x-1/2 place-items-center rounded-full">
          {badge}
        </div>
        <p className="text-center text-lg leading-tight font-semibold text-balance">
          {name}
        </p>
        <label
          htmlFor={id}
          className="flex cursor-text items-baseline justify-center gap-[10px] py-4"
        >
          <input
            id={id}
            // The one thing asked on this page.
            autoFocus
            inputMode="decimal"
            autoComplete="off"
            aria-label={`Quantité, ${name}`}
            aria-invalid={failure ? true : undefined}
            aria-describedby={failure ? `${id}-failure` : undefined}
            placeholder="0"
            value={value}
            onChange={(event) => {
              const next = typedQuantity(event.target.value)
              if (next !== null) onChange(next)
            }}
            style={{
              width: `${shown.length + 0.3}ch`,
              fontSize: sizeOf(shown),
            }}
            className="font-figure placeholder:text-foreground/25 caret-primary max-w-[72%] min-w-0 bg-transparent text-center leading-none outline-none"
          />
          <span className="text-muted-foreground font-semibold">{unit}</span>
        </label>
        {children && <dl>{children}</dl>}
      </div>
      {failure && (
        <FieldError id={`${id}-failure`} className="text-center">
          {failure}
        </FieldError>
      )}
      {keys ? (
        <AmountKeys
          addLabel={addLabel}
          onBack={onBack}
          onRemove={onRemove}
          disabled={disabled}
          busy={busy}
        />
      ) : (
        // « Entrée » still adds it.
        <button type="submit" hidden />
      )}
    </form>
  )
}

/** « Retirer » over « Retour » and « Ajouter », those the screen has. */
function AmountKeys({
  addLabel,
  onBack,
  onRemove,
  disabled,
  busy,
}: {
  addLabel: string
  onBack?: () => void
  onRemove?: () => void
  disabled: boolean
  busy: boolean
}) {
  return (
    <div className="mt-auto space-y-2 sm:mt-0">
      {onRemove && (
        <Button
          type="button"
          variant="secondary"
          ghost
          size="lg"
          fullWidth
          disabled={busy}
          onClick={onRemove}
        >
          Retirer
        </Button>
      )}
      <div className="flex gap-2 *:flex-1">
        {onBack && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            fullWidth
            disabled={busy}
            onClick={onBack}
          >
            Retour
          </Button>
        )}
        <Button
          type="submit"
          size="lg"
          fullWidth
          disabled={disabled}
          loading={busy}
        >
          {addLabel}
        </Button>
      </div>
    </div>
  )
}

/** One row under the figure: « Prix d’un titre », « En tout ». */
export function HoldingRow({
  label,
  htmlFor,
  children,
}: {
  label: string
  /** The field's id, when the row is typed. */
  htmlFor?: string
  children: ReactNode
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3">
      <dt className="text-muted-foreground min-w-0 leading-tight">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : label}
      </dt>
      <dd className="shrink-0 text-right font-semibold tabular-nums">
        {children}
      </dd>
    </div>
  )
}

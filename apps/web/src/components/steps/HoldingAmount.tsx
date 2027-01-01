import { typedQuantity } from '@capi/shared/holding'
import { Button, FieldError } from '@capi/ui'
import { useId } from 'react'
import type { ReactNode } from 'react'
import { StepTitle } from './parts'

/** The figure and its unit, as large as their line allows, in px. */
const sizeOf = (shown: string) =>
  `clamp(24px, ${Math.round(330 / shown.length)}px, 74px)`

interface HoldingCardProps {
  /** What is counted, in a disc of 76px. */
  badge: ReactNode
  name: string
  /** « titres », « BTC ». */
  unit: string
  /** The quantity as typed. */
  value: string
  onChange: (value: string) => void
  /** What went wrong, in a few words. */
  failure?: string | null
  /** The rows under the figure (`HoldingRow`): what one is worth, and all. */
  children?: ReactNode
}

/**
 * One big figure on a white card (#1955), for a share, a fund or a coin
 * chosen just before: its badge straddles the top of the card. Without
 * keys, for a panel that has its own at its foot.
 */
export function HoldingCard({
  badge,
  name,
  unit,
  value,
  onChange,
  failure,
  children,
}: HoldingCardProps) {
  const id = useId()
  const shown = value || '0'
  return (
    <>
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
          <span className="text-muted-foreground shrink-0 font-semibold whitespace-nowrap">
            {unit}
          </span>
        </label>
        {children && <dl className="space-y-1.5">{children}</dl>}
      </div>
      {failure && (
        <FieldError id={`${id}-failure`} className="text-center">
          {failure}
        </FieldError>
      )}
    </>
  )
}

/**
 * « Combien tu en as ? » (#1955, the owner's « Un par un », 2027-01-01): a
 * whole screen for one `HoldingCard`, its title over it and its keys at its
 * foot.
 */
export function HoldingAmount({
  title = 'Combien tu en as ?',
  addLabel = 'Ajouter',
  onAdd,
  onBack,
  onRemove,
  disabled = false,
  busy = false,
  ...card
}: HoldingCardProps & {
  title?: string
  addLabel?: string
  onAdd: () => void
  onBack?: () => void
  /** Takes it off the list; left out while it is not on it. */
  onRemove?: () => void
  /** Nothing to add yet. */
  disabled?: boolean
  busy?: boolean
}) {
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        if (!disabled && !busy) onAdd()
      }}
    >
      <StepTitle title={title} />
      <HoldingCard {...card} />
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
    </form>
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
    <div className="flex min-h-[44px] items-center justify-between gap-3 text-[17px]">
      <dt className="text-muted-foreground min-w-0 leading-tight">
        {htmlFor ? <label htmlFor={htmlFor}>{label}</label> : label}
      </dt>
      <dd className="shrink-0 text-right font-semibold tabular-nums">
        {children}
      </dd>
    </div>
  )
}

import { typedQuantity } from '@capi/shared/holding'
import { formatCents } from '@capi/shared/money'
import { AnswerFigure, Button, FieldError } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { useId } from 'react'
import type { ReactNode } from 'react'

/** Under ten euros the cents are what one reads. */
const SMALL_CENTS = 1000

interface HoldingCardProps {
  /** What is counted: its logo on a tile of 56px. */
  badge: ReactNode
  name: string
  /** What it is, under its name: « AIR · Action ». */
  detail?: string
  /** What they are worth together; null while it is not known. */
  worthCents: number | null
  /** What was won or lost since it was bought. */
  gain?: { cents: number; text: string } | null
  /** « BTC », after the quantity; none for titles. */
  unit?: string
  /** The quantity as typed. */
  value: string
  onChange: (value: string) => void
  /** What went wrong, in a few words. */
  failure?: string | null
  /** The fields after the quantity (`HoldingField`): what one is worth. */
  children?: ReactNode
}

/**
 * How many of a share, a fund or a coin one has (#1955), as a broker's own
 * page says it (the owner, 2027-01-01: « pas très pro », « Comme un
 * courtier »): its logo and its name, what they are worth as the one big
 * figure, then a white card with what is typed, a field a line. Without
 * keys, for a panel that has its own at its foot.
 */
export function HoldingCard({
  badge,
  name,
  detail,
  worthCents,
  gain,
  unit,
  value,
  onChange,
  failure,
  children,
}: HoldingCardProps) {
  const failureId = useId()
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3.5 px-1">
        {badge}
        <div className="min-w-0">
          <h2 className="line-clamp-2 text-[22px] leading-tight font-semibold tracking-tight">
            {name}
          </h2>
          {detail && <p className="text-muted-foreground">{detail}</p>}
        </div>
      </div>
      <AnswerFigure
        className={cn('px-1', worthCents === null && 'opacity-35')}
        label="Valeur"
        value={formatCents(worthCents ?? 0)}
        exact={worthCents !== null && worthCents < SMALL_CENTS}
        pill={
          gain && (
            <span
              className={cn(
                'inline-flex rounded-full px-3 py-1 text-[16px] font-semibold whitespace-nowrap tabular-nums',
                gain.cents > 0
                  ? 'bg-done/15 text-chart-delta-good'
                  : 'bg-muted text-chart-delta-bad',
              )}
            >
              {gain.text}
            </span>
          )
        }
      />
      <div className="card-surface rounded-card p-1.5">
        <HoldingField
          label="Quantité"
          value={value}
          onChange={(text) => {
            const next = typedQuantity(text)
            if (next !== null) onChange(next)
          }}
          unit={unit}
          placeholder="0"
          strong
          describedBy={failure ? failureId : undefined}
        />
        {children}
        {/* On the card: its red cannot be read on the welcome's blue. */}
        {failure && (
          <FieldError id={failureId} className="px-3.5 py-2">
            {failure}
          </FieldError>
        )}
      </div>
    </div>
  )
}

/**
 * One figure typed on a line of the card, its name on the left: the whole
 * line is the field, pale blue while one types in it.
 */
export function HoldingField({
  label,
  value,
  onChange,
  unit,
  placeholder,
  strong = false,
  describedBy,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  /** « € », « BTC », after what is typed. */
  unit?: string
  placeholder: string
  /** The one thing asked on the page: larger, and typed at once. */
  strong?: boolean
  /** What went wrong, when something did. */
  describedBy?: string
}) {
  return (
    <label className="group focus-within:bg-primary/10 flex min-h-[56px] cursor-text items-center gap-3 rounded-[18px] px-3.5 text-[17px] transition-colors duration-150">
      <span className="text-muted-foreground group-focus-within:text-primary shrink-0 leading-tight transition-colors duration-150">
        {label}
      </span>
      <input
        // Without the unit, which the line holds too.
        aria-label={label}
        autoFocus={strong}
        inputMode="decimal"
        autoComplete="off"
        placeholder={placeholder}
        value={value}
        aria-invalid={describedBy ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'placeholder:text-muted-foreground/60 caret-primary min-w-0 flex-1 self-stretch bg-transparent text-right font-semibold tabular-nums outline-none',
          strong && 'text-[24px]',
        )}
      />
      {unit && (
        <span
          aria-hidden
          className="-ml-2 shrink-0 font-semibold whitespace-nowrap"
        >
          {unit}
        </span>
      )}
    </label>
  )
}

/**
 * A whole screen for one `HoldingCard` (#1955, the owner's « Un par un »,
 * 2027-01-01), its keys at its foot.
 */
export function HoldingAmount({
  addLabel = 'Ajouter',
  onAdd,
  onBack,
  onRemove,
  disabled = false,
  busy = false,
  ...card
}: HoldingCardProps & {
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

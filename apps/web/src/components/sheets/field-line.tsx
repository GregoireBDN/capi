import { cn, FieldError, Input, SettingDisc } from '@capi/ui'
import { TagIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useId } from 'react'
import type { ComponentProps, ReactNode } from 'react'
import { AmountField } from '#/components/amount'

/** Under 360px a `SettingRow`'s value goes whole under its label, never cut. */
export const WHOLE_VALUE =
  'max-[359px]:[&_[data-slot=setting-value]]:basis-auto max-[359px]:[&_[data-slot=setting-value]]:text-left'

/** A field that reads as the row's value: no box, on the right. */
const BARE =
  'h-[44px] w-full rounded-lg border-0 bg-transparent bg-none px-1 text-[16px] shadow-none md:text-[16px]'

/** The same for a `DateField`: its day alone, without its calendar icon. */
export const BARE_DATE = cn(BARE, 'justify-end [&_svg]:hidden')

/** The same for a text `Input`: typed on the right. */
export const BARE_TEXT =
  'h-[44px] w-full rounded-lg border-0 bg-transparent! bg-none! px-1 text-right text-[16px] shadow-none! md:text-[16px]'

/** An `AmountField` that reads as the row's value. */
export function BareAmountField({
  className,
  ...props
}: Omit<ComponentProps<typeof AmountField>, 'groupClassName'>) {
  return (
    <AmountField
      placeholder="0,00"
      groupClassName={cn(
        BARE,
        'not-focus-within:bg-transparent! not-focus-within:shadow-none! [&_[data-slot=input-group-addon]]:pr-0',
      )}
      className={cn(
        'h-full px-1 text-right text-[16px] md:text-[16px]',
        className,
      )}
      {...props}
    />
  )
}

/** A `SettingRow` whose field is in the row (#1263). */
export function FieldLine({
  icon,
  color,
  label,
  htmlFor,
  stacks = false,
  error,
  children,
}: {
  icon: LucideIcon
  color: string
  label: string
  htmlFor: string
  /** Under 360px the field goes whole under its label. */
  stacks?: boolean
  /** What is wrong with it, under the row. */
  error?: string
  children: ReactNode
}) {
  return (
    <div>
      <div className="flex min-h-[56px] items-center gap-3 px-3 text-[16px]">
        <SettingDisc icon={icon} color={color} />
        <div
          className={cn(
            'flex min-w-0 flex-1 items-center gap-x-3',
            stacks && 'max-[359px]:flex-col max-[359px]:items-stretch',
          )}
        >
          <label
            htmlFor={htmlFor}
            className={cn(
              'shrink-0 py-2 break-normal',
              stacks && 'max-[359px]:pb-0',
            )}
          >
            {label}
          </label>
          <div className="min-w-0 flex-1">{children}</div>
        </div>
      </div>
      {error && (
        <FieldError className="pr-3 pb-2 pl-[64px]">{error}</FieldError>
      )}
    </div>
  )
}

/**
 * « Nom », typed on its line under the card that shows it (#1707): what can
 * be changed is never in the card. The app's `NameRow`.
 */
export function NameLine({
  value,
  onChange,
  maxLength,
  placeholder,
  error,
}: {
  value: string
  onChange: (value: string) => void
  maxLength: number
  /** An example of a name. */
  placeholder: string
  error?: string
}) {
  const id = useId()
  return (
    <FieldLine
      icon={TagIcon}
      color="var(--primary)"
      label="Nom"
      htmlFor={id}
      error={error}
    >
      <Input
        id={id}
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error !== undefined}
        autoComplete="off"
        enterKeyHint="done"
        onChange={(event) => onChange(event.target.value)}
        className={cn(BARE_TEXT, 'font-semibold placeholder:font-normal')}
      />
    </FieldLine>
  )
}

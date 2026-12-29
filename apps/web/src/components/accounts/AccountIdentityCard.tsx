import { cn, FieldError } from '@capi/ui'
import { FileTextIcon } from 'lucide-react'
import type { AccountDto } from '#/api/types.gen'
import { LARGE_AMOUNT_CENTS } from '@capi/shared/amounts'
import {
  CardAmountField,
  ON_CARD_FIELD,
  useSignedText,
} from '#/components/amount'
import { CRYPTO_SOURCE_LABELS } from '#/components/crypto'
import { ACCOUNT_TYPE_ICONS, CHEQUE_WAVES } from '#/components/shared'
import { ACCOUNT_TYPE_LABELS } from '@capi/shared/accounts'
import { formatCents } from '@capi/shared/money'
import {
  institutionPlaceholder,
  isGiftCardType,
  NAME_MAX,
  startLabel,
  takesFollow,
} from '@capi/shared/account-form'
import type { FormErrors, FormValues } from './account-form'

/** A gift card holds at most 10 000 € (an amount typo guard). */
const GIFT_CARD_MAX_CENTS = 1_000_000

/** Paler than a subscription's: white text stays ≥ 4.5:1 on every type. */
const FIELD = cn(ON_CARD_FIELD, 'bg-white/15 placeholder:text-white/85')

/**
 * The type's colour at one lightness, so that white reads as well on yellow
 * as on blue: 0.4 is the brightest that keeps 4.5:1 on every type, both themes.
 * Its chroma goes down with it, or orange would be clipped to red.
 */
const shade = (color: string, lightness: number) =>
  `oklch(from ${color} ${lightness} calc(c * 0.7) h)`

/** Where a crypto account's holdings come from, fixed at its creation. */
function cryptoSource({ cryptoSource: source, institution }: AccountDto) {
  return [source && CRYPTO_SOURCE_LABELS[source], institution]
    .filter(Boolean)
    .join(' · ')
}

interface CardProps {
  values: FormValues
  /** The account being edited, absent for a new one. */
  account?: AccountDto
  shown: FormErrors
  set: (patch: Partial<FormValues>) => void
  onName: (name: string) => void
}

/** The few words over a figure of the cheque. */
const CAPTION = 'text-[13.5px] leading-none text-white/85'

/**
 * What a new account starts with, typed; an imported one's balance comes
 * from its statements: a line as tall says so, so the panel keeps its height.
 */
function StartFigure({ values, shown, set }: CardProps) {
  const signed = useSignedText(values.value, (value) => set({ value }))
  const label = startLabel(values.type)
  if (!label) return null
  const followed = takesFollow(values.type)
  if (followed && values.follow === 'imports')
    return (
      <div className="space-y-3 pt-1">
        <p aria-hidden className={CAPTION}>
          Solde
        </p>
        <p className="flex h-[52px] items-center gap-2 text-[16px] font-medium">
          <FileTextIcon aria-hidden className="size-[20px] shrink-0" />
          Solde lu sur les relevés
        </p>
      </div>
    )
  return (
    <div className="space-y-3 pt-1">
      <p aria-hidden className={CAPTION}>
        {label}
      </p>
      <div className="flex h-[52px] items-center">
        <CardAmountField
          label={label}
          maxCents={
            isGiftCardType(values.type)
              ? GIFT_CARD_MAX_CENTS
              : LARGE_AMOUNT_CENTS
          }
          invalid={shown.value !== undefined}
          ink={shade(ACCOUNT_TYPE_ICONS[values.type].color, 0.4)}
          className="bg-white/15"
          // An overdraft: only a « Solde seul » balance goes below zero.
          {...(followed
            ? signed
            : {
                value: values.value,
                onValueChange: (value: string) => set({ value }),
              })}
        />
      </div>
    </div>
  )
}

/**
 * The top of the account form (#1276), drawn like Salaire's cheque (#1530,
 * the owner's « A · Chèque à talon », 2026-12-27): the same paper in its
 * type's colour, a stub with the type's icon and name, the perforation,
 * then its name and its bank typed on it and its balance, or what a new
 * one starts with, as the figure.
 */
export function AccountIdentityCard(props: CardProps) {
  const { values, account, shown, set, onName } = props
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[values.type]
  const error = shown.name ?? shown.institution ?? shown.value
  return (
    <div className="space-y-2">
      <section
        aria-label="Compte"
        className="relative flex overflow-hidden rounded-[22px] text-white"
        style={{
          // Lighter only in the corner the stub's white disc sits in: white
          // text starts where the colour is at 0.4 or deeper (4.5:1).
          backgroundImage: `${CHEQUE_WAVES}, linear-gradient(135deg, ${shade(color, 0.46)}, ${shade(color, 0.4)} 40%, ${shade(color, 0.3)})`,
          boxShadow: `0 18px 36px -18px ${shade(color, 0.4)}`,
        }}
      >
        <div className="flex w-[84px] shrink-0 flex-col items-center gap-2 bg-black/12 px-2 py-4 max-[359px]:w-[60px]">
          <span
            aria-hidden
            className="grid size-[44px] shrink-0 place-items-center rounded-full bg-white [&>svg]:size-[22px]"
            style={{ color: shade(color, 0.4) }}
          >
            <Icon />
          </span>
          <p className="mt-auto text-center text-[12.5px] leading-[1.15] font-semibold text-balance max-[359px]:sr-only">
            {ACCOUNT_TYPE_LABELS[values.type]}
          </p>
        </div>
        <div className="relative min-w-0 flex-1 space-y-2 py-4 pr-4 pl-[18px] max-[359px]:pr-3 max-[359px]:pl-[14px]">
          {/* The perforation between stub and cheque. */}
          <span
            aria-hidden
            className="absolute inset-y-3 left-0 border-l-2 border-dotted border-white/50"
          />
          <input
            aria-label="Nom"
            aria-invalid={shown.name !== undefined}
            placeholder="Nom"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={NAME_MAX}
            value={values.name}
            onChange={(event) => onName(event.target.value)}
            className={cn(
              FIELD,
              'h-[44px] w-full min-w-0 px-3 text-[19px] font-semibold caret-white max-[359px]:text-[17px]',
            )}
          />
          {values.type === 'crypto' ? (
            // A new one's source is chosen right under the card.
            account && (
              <p className="flex min-h-[44px] items-center px-3 text-[16px]">
                {cryptoSource(account)}
              </p>
            )
          ) : (
            <input
              aria-label="Établissement"
              aria-invalid={shown.institution !== undefined}
              placeholder={institutionPlaceholder(values.type)}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={NAME_MAX}
              value={values.institution}
              onChange={(event) => set({ institution: event.target.value })}
              className={cn(
                FIELD,
                'h-[44px] w-full min-w-0 px-3 text-[16px] caret-white',
              )}
            />
          )}
          {!account && <StartFigure {...props} />}
          {account?.balanceCents != null && (
            <p className="font-figure pt-1 text-[38px] leading-[52px] whitespace-nowrap max-[359px]:text-[32px]">
              {formatCents(account.balanceCents)}
            </p>
          )}
        </div>
      </section>
      {error && <FieldError className="px-1">{error}</FieldError>}
    </div>
  )
}

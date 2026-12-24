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
import { ACCOUNT_TYPE_ICONS } from '#/components/shared'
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
      <p className="flex h-[52px] items-center gap-2 text-[16px] font-medium">
        <FileTextIcon aria-hidden className="size-[20px] shrink-0" />
        Solde lu sur les relevés
      </p>
    )
  return (
    <div className="flex h-[52px] items-center">
      <CardAmountField
        label={label}
        maxCents={
          isGiftCardType(values.type) ? GIFT_CARD_MAX_CENTS : LARGE_AMOUNT_CENTS
        }
        invalid={shown.value !== undefined}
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
  )
}

/**
 * The top of the account form (#1276): a card filled with its type's colour,
 * like a subscription's (#1253), its name and its bank typed on it, then its
 * balance, or what a new one starts with.
 */
export function AccountIdentityCard(props: CardProps) {
  const { values, account, shown, set, onName } = props
  const { icon: Icon, color } = ACCOUNT_TYPE_ICONS[values.type]
  const error = shown.name ?? shown.institution ?? shown.value
  return (
    <div className="space-y-2">
      <section
        aria-label="Compte"
        className="rounded-card space-y-4 p-4 text-white"
        style={{
          background: `linear-gradient(135deg, ${shade(color, 0.4)}, ${shade(color, 0.32)})`,
          boxShadow: `0 14px 28px -14px ${shade(color, 0.4)}`,
        }}
      >
        <div className="flex items-start gap-3 max-[359px]:gap-2">
          <span
            aria-hidden
            className="grid size-[44px] shrink-0 place-items-center rounded-full bg-white [&>svg]:size-[22px]"
            style={{ color: shade(color, 0.4) }}
          >
            <Icon />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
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
          </div>
        </div>
        {!account && <StartFigure {...props} />}
        {account?.balanceCents != null && (
          <p className="font-figure text-[38px] leading-[52px] whitespace-nowrap max-[359px]:text-[32px]">
            {formatCents(account.balanceCents)}
          </p>
        )}
      </section>
      {error && <FieldError className="px-1">{error}</FieldError>}
    </div>
  )
}

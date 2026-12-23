import { cn, FieldError } from '@capi/ui'
import type { AccountDto } from '#/api/types.gen'
import { CRYPTO_SOURCE_LABELS, cryptoProviderName } from '#/components/crypto'
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from '#/components/shared'
import { institutionPlaceholder, NAME_MAX } from './account-form'
import type { FormErrors, FormValues } from './account-form'

/**
 * The name as big as fits beside the badge: the card's width less the badge
 * and the gaps, over its letters (about 0.56em each). Never under 16px, where
 * an iPhone zooms on the field.
 */
const nameSize = (name: string) =>
  `clamp(16px, calc((100cqi - 128px) / ${Math.max(name.length, 1) * 0.56}), 25px)`

const FIELD =
  'placeholder:text-muted-foreground focus-visible:ring-ring/50 -mx-2 w-[calc(100%+1rem)] min-w-0 rounded-xl bg-transparent px-2 outline-none focus-visible:ring-[3px]'

/** Where a crypto account's holdings come from, fixed at its creation. */
function sourceText(values: FormValues, account: AccountDto | undefined) {
  const source = account ? account.cryptoSource : values.cryptoKind
  const place = account ? account.institution : cryptoProviderName(values)
  return (
    [source && CRYPTO_SOURCE_LABELS[source], place]
      .filter(Boolean)
      .join(' · ') || ACCOUNT_TYPE_LABELS.crypto
  )
}

/**
 * The top of the account form (#1276, the owner's « Carte pâle »): a card
 * tinted with its type's colour, its badge, its name and its bank typed on it.
 */
export function AccountIdentityCard({
  values,
  account,
  shown,
  onName,
  onInstitution,
}: {
  values: FormValues
  /** The account being edited, absent for a new one. */
  account?: AccountDto
  shown: FormErrors
  onName: (name: string) => void
  onInstitution: (institution: string) => void
}) {
  const { icon: Icon, className, color } = ACCOUNT_TYPE_ICONS[values.type]
  const error = shown.name ?? shown.institution
  return (
    <div
      className="card-surface rounded-card @container p-4 transition-colors"
      style={{
        backgroundColor: `color-mix(in srgb, ${color} 16%, var(--card))`,
      }}
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className={cn(
            'grid size-[72px] shrink-0 place-items-center rounded-full max-[359px]:size-[56px] [&>svg]:size-[36px] max-[359px]:[&>svg]:size-[28px]',
            className,
          )}
        >
          <Icon />
        </span>
        <div className="min-w-0 flex-1">
          <input
            aria-label="Nom"
            aria-invalid={shown.name !== undefined}
            placeholder="Nom"
            autoComplete="off"
            enterKeyHint="done"
            maxLength={NAME_MAX}
            value={values.name}
            onChange={(event) => onName(event.target.value)}
            style={{ fontSize: nameSize(values.name) }}
            className={cn(FIELD, 'h-[44px] font-bold tracking-tight')}
          />
          {values.type === 'crypto' ? (
            <p className="flex min-h-[44px] items-center text-[16px]">
              {sourceText(values, account)}
            </p>
          ) : (
            <input
              aria-label="Établissement"
              aria-invalid={shown.institution !== undefined}
              placeholder={institutionPlaceholder(values.type)}
              autoComplete="off"
              enterKeyHint="done"
              maxLength={NAME_MAX}
              value={values.institution}
              onChange={(event) => onInstitution(event.target.value)}
              className={cn(FIELD, 'h-[44px] text-[16px]')}
            />
          )}
        </div>
      </div>
      {error && <FieldError className="pt-2">{error}</FieldError>}
    </div>
  )
}

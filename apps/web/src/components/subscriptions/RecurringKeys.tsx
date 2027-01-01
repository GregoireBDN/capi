import { cn, Spinner } from '@capi/ui'
import {
  ArrowRightLeftIcon,
  BanIcon,
  EyeOffIcon,
  RotateCcwIcon,
  UsersIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { RecurringItemDto } from '#/api/types.gen'
import { sharedNames } from '@capi/shared/charge-part'
import { useModuleOn } from '#/lib/modules'

/** One round key and its word under it. */
function RoundAction({
  icon: Icon,
  text,
  label = text,
  tone = 'primary',
  disabled,
  loading = false,
  onClick,
}: {
  icon: LucideIcon
  text: string
  /** Its accessible name, when the word alone is too short. */
  label?: string
  tone?: 'primary' | 'danger'
  disabled: boolean
  loading?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="group flex min-w-0 flex-1 flex-col items-center gap-1.5 rounded-2xl outline-none disabled:opacity-50"
    >
      <span
        className={cn(
          'card-surface grid size-[54px] place-items-center rounded-full transition-transform group-active:scale-95 [&_svg]:size-[22px]',
          'group-focus-visible:ring-ring/50 group-focus-visible:ring-[3px]',
          tone === 'danger' ? 'text-destructive' : 'text-primary',
        )}
      >
        {loading ? <Spinner /> : <Icon aria-hidden />}
      </span>
      <span
        aria-hidden
        className="max-w-full truncate text-[14px] leading-tight font-medium"
      >
        {text}
      </span>
    </button>
  )
}

/**
 * What can be done with a recurring item, under its card (#1253): a new
 * plan (#914), sharing it (#359), « Résilier » (#270), « Ignorer » or back
 * to the suggestions. Only those that apply are drawn.
 */
export function RecurringKeys({
  item,
  disabled,
  dismissing,
  onChangePlan,
  onShare,
  onEnd,
  onDismiss,
  onRestore,
}: {
  item: RecurringItemDto
  disabled: boolean
  /** « Ignorer » or « Rétablir » is being saved. */
  dismissing: boolean
  onChangePlan?: (item: RecurringItemDto) => void
  onShare: () => void
  onEnd: (item: RecurringItemDto) => void
  onDismiss: () => void
  onRestore: () => void
}) {
  const sharing = useModuleOn('shared-expenses')
  const shared = sharedNames(item).length > 0
  const debit = item.direction === 'debit'
  const confirmed = item.status === 'confirmed'
  return (
    <div role="group" aria-label="Actions" className="flex gap-1">
      {onChangePlan && debit && (
        <RoundAction
          icon={ArrowRightLeftIcon}
          text="Offre"
          label="Changer d’offre"
          disabled={disabled}
          onClick={() => onChangePlan(item)}
        />
      )}
      {sharing && confirmed && (
        <RoundAction
          icon={UsersIcon}
          text={shared ? 'Partage' : 'Partager'}
          label={shared ? 'Modifier le partage' : 'Partager'}
          disabled={disabled}
          onClick={onShare}
        />
      )}
      {/* « Résilier » is for debits; credits would « Arrêter » (later). */}
      {confirmed && debit && item.endedOn === null && (
        <RoundAction
          icon={BanIcon}
          text="Résilier"
          tone="danger"
          disabled={disabled}
          onClick={() => onEnd(item)}
        />
      )}
      {item.status === 'dismissed' ? (
        <RoundAction
          icon={RotateCcwIcon}
          text="Rétablir"
          disabled={disabled}
          loading={dismissing}
          onClick={onRestore}
        />
      ) : (
        <RoundAction
          icon={EyeOffIcon}
          text="Ignorer"
          disabled={disabled}
          loading={dismissing}
          onClick={onDismiss}
        />
      )}
    </div>
  )
}

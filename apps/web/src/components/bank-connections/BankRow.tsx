import { cn } from '@capi/ui'
import {
  CheckIcon,
  LandmarkIcon,
  LinkIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import { consentLeft, feedsOf, readUntil } from '@capi/shared/bank-connection'
import { formatShortDay } from '@capi/shared/period'
import { BankDisc, RenewSoon } from './parts'
import { renewConsent } from './queries'
import { useBankPage, useBankUpdate } from './use-bank-update'

/**
 * A connected bank on the pale blue card of Relevés (#1314, #1650): its logo
 * and its name, which open its panel, and one white key for all its
 * accounts. Its consent only shows in its last week, or once it is over.
 */
export function BankRow({
  connection,
  today,
  onOpen,
  onReads,
}: {
  connection: BankConnectionDto
  today: string
  onOpen: () => void
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const left = consentLeft(connection, today)
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Réglages de ${connection.bankName}`}
          className="focus-visible:ring-ring/50 flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full text-left outline-none focus-visible:ring-[3px]"
        >
          <BankDisc name={connection.bankName} icon={LandmarkIcon} />
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {connection.bankName}
            </span>
            {connection.state === 'ended' && (
              <LastRead connection={connection} today={today} />
            )}
          </span>
        </button>
        <BankKey
          connection={connection}
          over={left === null}
          onOpen={onOpen}
          onReads={onReads}
        />
      </div>
      {left?.soon && (
        // Within the week: its year says nothing.
        <RenewSoon
          until={formatShortDay(left.until, left.until.slice(0, 4))}
          onBlue
        />
      )}
    </div>
  )
}

/** A key on the pale blue card: white, never the same blue twice. */
export function WhiteKey({
  icon: Icon,
  busy = false,
  label,
  onClick,
  children,
}: {
  icon: LucideIcon
  busy?: boolean
  /** Read out when the word on the key is not enough. */
  label?: string
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-busy={busy}
      disabled={busy}
      onClick={onClick}
      className="touch-hitbox bg-card text-primary focus-visible:ring-ring/50 inline-flex h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[16px] font-semibold whitespace-nowrap outline-none focus-visible:ring-[3px] max-[350px]:px-3"
    >
      <Icon
        aria-hidden
        strokeWidth={2.4}
        className={cn('size-[17px] max-[350px]:hidden', busy && 'animate-spin')}
      />
      <span className="cap-trim">{children}</span>
    </button>
  )
}

/** « ✓ 22 déc. », or that the bank waits for the user's agreement. */
export function LastRead({
  connection,
  today,
}: {
  connection: BankConnectionDto
  today: string
}) {
  const until = readUntil(connection)
  if (connection.state === 'ended') {
    return (
      <span className="text-warning-foreground dark:text-warning flex items-center gap-1 text-xs whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0">
        <TriangleAlertIcon aria-hidden />
        Accord terminé
      </span>
    )
  }
  if (!until) return null
  return (
    <span className="text-muted-foreground flex items-center gap-1 text-xs whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0">
      <CheckIcon
        aria-label="À jour jusqu’au"
        className="text-success-foreground dark:text-success"
      />
      {formatShortDay(until, today.slice(0, 4))}
    </span>
  )
}

/** The one thing to do: update, renew, or say which account it feeds. */
function BankKey({
  connection,
  over,
  onOpen,
  onReads,
}: {
  connection: BankConnectionDto
  over: boolean
  onOpen: () => void
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const update = useBankUpdate(onReads)
  const renew = useBankPage(renewConsent)
  if (over) {
    return (
      <WhiteKey
        icon={RefreshCwIcon}
        busy={renew.isPending || renew.isSuccess}
        onClick={() => renew.mutate(connection.id)}
      >
        Renouveler
      </WhiteKey>
    )
  }
  if (feedsOf(connection).length === 0) {
    return (
      <WhiteKey icon={LinkIcon} onClick={onOpen}>
        Choisir le compte
      </WhiteKey>
    )
  }
  return (
    <WhiteKey
      icon={RefreshCwIcon}
      busy={update.isPending}
      onClick={() => update.mutate({ connection })}
    >
      Mettre à jour
    </WhiteKey>
  )
}

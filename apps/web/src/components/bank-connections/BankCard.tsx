import { Button, Card } from '@capi/ui'
import {
  CheckIcon,
  ChevronRightIcon,
  LinkIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { BankConnectionDto, ImportDetailDto } from '#/api'
import { formatShortDay } from '@capi/shared/period'
import { consentLeft, feedsOf, readUntil } from './connection'
import { BankTile, ConsentDays } from './parts'
import { renewConsent } from './queries'
import { useBankPage, useBankUpdate } from './use-bank-update'

/**
 * A connected bank (#1314, the owner's « Carte banque en haut »): its name,
 * the last day read, the days left of its consent, and one key for all its
 * accounts. Its top opens its panel.
 */
export function BankCard({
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
    <Card className="gap-4 px-4 py-4">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Réglages de ${connection.bankName}`}
        className="focus-visible:ring-ring/50 rounded-control -m-1 flex min-h-11 items-center gap-3 p-1 text-left outline-none focus-visible:ring-[3px]"
      >
        <BankTile name={connection.bankName} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">
            {connection.bankName}
          </span>
          <LastRead connection={connection} today={today} />
        </span>
        {left && (
          <span className="grid shrink-0 justify-items-end">
            <ConsentDays left={left} />
            <span className="text-muted-foreground text-xs">
              {left.days > 1 ? 'restants' : 'restant'}
            </span>
          </span>
        )}
        <ChevronRightIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 max-[359px]:hidden"
        />
      </button>
      <BankKey
        connection={connection}
        over={left === null}
        onOpen={onOpen}
        onReads={onReads}
      />
    </Card>
  )
}

/** « ✓ 22 déc. », or that the bank waits for the user's agreement. */
function LastRead({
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
      <Button
        size="lg"
        fullWidth
        loading={renew.isPending || renew.isSuccess}
        onClick={() => renew.mutate(connection.id)}
      >
        <RefreshCwIcon aria-hidden />
        Renouveler
      </Button>
    )
  }
  if (feedsOf(connection).length === 0) {
    return (
      <Button size="lg" fullWidth onClick={onOpen}>
        <LinkIcon aria-hidden />
        Choisir le compte
      </Button>
    )
  }
  return (
    <Button
      size="lg"
      fullWidth
      loading={update.isPending}
      onClick={() => update.mutate({ connection })}
    >
      <RefreshCwIcon aria-hidden />
      Mettre à jour
    </Button>
  )
}

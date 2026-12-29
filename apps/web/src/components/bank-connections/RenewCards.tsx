import { beforeDay, consentLeft } from '@capi/shared/bank-connection'
import { currentDay } from '@capi/shared/calendar'
import { Button } from '@capi/ui'
import { useQuery } from '@tanstack/react-query'
import { LandmarkIcon } from 'lucide-react'
import type { BankConnectionDto } from '#/api'
import { BankDisc } from './parts'
import { bankConnectionsQuery, renewConsent } from './queries'
import { useBankPage } from './use-bank-update'

/**
 * A consent in its last week (#1315, #1650), the app's own: a card like the
 * accounts' above them, the bank, before when, and « Renouveler ». Nothing
 * the rest of the time.
 */
export function RenewCards() {
  const connections = useQuery(bankConnectionsQuery).data?.connections ?? []
  const today = currentDay()
  return connections.map((connection) => {
    const left = consentLeft(connection, today)
    return left?.soon ? (
      <RenewCard
        key={connection.id}
        connection={connection}
        until={left.until}
      />
    ) : null
  })
}

function RenewCard({
  connection: { id, bankName },
  until,
}: {
  connection: BankConnectionDto
  until: string
}) {
  const renew = useBankPage(renewConsent)
  return (
    <section
      aria-label={`Accès à ${bankName}`}
      className="card-surface rounded-card flex min-h-[70px] items-center gap-2 px-3.5 py-2.5"
    >
      <BankDisc name={bankName} icon={LandmarkIcon} />
      <span className="ml-1 min-w-0 flex-1">
        <span className="block truncate font-semibold max-[350px]:text-[18px]">
          {bankName}
        </span>
        <span className="text-warning-foreground dark:text-warning block text-[16px] leading-snug md:text-sm">
          {beforeDay(until)}
        </span>
      </span>
      <Button
        size="sm"
        variant="secondary"
        className="touch-hitbox bg-primary/10 text-primary hover:bg-primary/15 shrink-0 rounded-full max-md:px-3 font-semibold"
        aria-label={`Renouveler l’accès à ${bankName}`}
        loading={renew.isPending || renew.isSuccess}
        onClick={() => renew.mutate(id)}
      >
        Renouveler
      </Button>
    </section>
  )
}
